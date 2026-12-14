import { errorCode, integerField, isEngineAnswer, parseResendTime, stringField } from './contact-engine-answer';
import { resendRefusal } from './contact-engine-refusals';
import {
  bodyOf, learnOffset, pollRule, setResendAt, step, storeDelivery, storeExpiry, unlockIfPromoted,
} from './contact-engine-store';
import { engineView } from './contact-engine-view';
import { retryAfterSeconds } from './resend-countdown';
import type { EngineAnswer, EngineState, EngineStep } from './contact-engine-types';

// ─── Resend: a tap, and what Core answered ──────────────────────────────────
//
// `clientRequestId` is reused only when Core did not answer (no HTTP answer, or
// a 5xx without an `error`, which is a gateway's page): one automatic retry
// after 1 s, then the next tap. Any answer from Core ends the id, because Core
// replays the stored outcome for a reused one.

/**
 * Fresh poll budgets a code may get from 409 `send_in_progress` (round 4,
 * decision 2, M5-SEC-12). Core's 409 names no wait and a pending status
 * clears busy, so without a cap every tap would buy ten more polls.
 */
export const MAX_SEND_IN_PROGRESS_BUDGETS = 3;
const RATE_LIMITED_WAIT_MS = 30_000;
const CATCH_ALL_WAIT_MS = 5_000;
const ENDS_SESSION = new Set(['session_declined', 'session_cancelled']);

export function resendStarted(state: EngineState, requestId: string): EngineState {
  return { ...state, pendingRequestId: requestId, pendingRequestIdAtMs: null, error: null, generation: state.generation + 1 };
}

/** No answer from Core: nothing came back, or a 5xx page without Core's `error`. */
export function lostAnswer(answer: EngineAnswer): 'transport' | 'gateway' | null {
  if (answer.kind === 'transport') return 'transport';
  return answer.status >= 500 && errorCode(answer.body) === null ? 'gateway' : null;
}

function lost(state: EngineState, kind: 'transport' | 'gateway', attempt: 1 | 2, receivedAtMs: number): EngineStep {
  if (attempt === 1) return step({ ...state, retryPending: true }, { effect: 'retrySameRequest', requestId: 'keep' });
  // Kept for the next tap, for a while only (contact-request-id.ts keptRequestId, M5-SEC-06).
  const next = { ...state, retryPending: false, inProgress: false, pendingRequestIdAtMs: receivedAtMs };
  if (kind === 'transport') next.error = { key: 'contact.error.network', serverMessage: null, source: 'engine' };
  else {
    next.error = { key: 'contact.error.generic', serverMessage: null, source: 'engine' };
    next.retryUntilMs = receivedAtMs + CATCH_ALL_WAIT_MS;
  }
  return step(next, { requestId: 'keep' });
}

function delivered(state: EngineState, answer: EngineAnswer, receivedAtMs: number): EngineStep {
  const body = bodyOf(answer);
  storeDelivery(state, body, receivedAtMs);
  storeExpiry(state, body);
  const length = integerField(body, 'codeLength');
  if (length !== null) state.codeLength = length;
  const channel = stringField(body, 'deliveryChannel');
  if (channel !== null) state.serverChannel = channel;
  Object.assign(state, { block: null, retryUntilMs: 0, error: null, codeEpoch: state.codeEpoch + 1, sendInProgressCount: 0 });
  unlockIfPromoted(state, true);
  const poll = pollRule(state);
  // Focus follows a new code only into a field that can take it.
  const focus = engineView(state, { nowMs: receivedAtMs }).codeField === 'enabled';
  return step(state, { effect: focus ? 'focusCode' : 'none', poll, clearCode: true, requestId: 'clear' });
}

export function resendAnswered(prev: EngineState, answer: EngineAnswer, attempt: 1 | 2): EngineStep {
  const receivedAtMs = answer.clock.receivedAtMs;
  const kind = lostAnswer(answer);
  if (kind) return lost(prev, kind, attempt, receivedAtMs);
  const status = answer.kind === 'http' ? answer.status : 0;
  const body = bodyOf(answer);
  const code = errorCode(body);
  const otherChallenge = stringField(body, 'challengeId');
  if (status === 200 && otherChallenge !== null && otherChallenge !== prev.challengeId) {
    // Not this challenge's answer, but Core did answer this id: it is spent, and nothing is in flight.
    const settled = { ...prev, pendingRequestId: null, pendingRequestIdAtMs: null, retryPending: false, inProgress: false };
    return step(settled, { requestId: 'clear' });
  }
  if (code !== null && ENDS_SESSION.has(code)) return step(prev, { effect: 'endSession', requestId: 'clear' });

  const state: EngineState = {
    ...prev,
    delivery: prev.delivery ? { ...prev.delivery } : null,
    pendingRequestId: null,
    pendingRequestIdAtMs: null,
    retryPending: false,
    inProgress: false,
  };
  learnOffset(state, answer);
  if (status === 200 && isEngineAnswer(body)) return delivered(state, answer, receivedAtMs);
  const done = (extra: Parameters<typeof step>[1] = {}) => step(state, { requestId: 'clear', ...extra });

  if (status === 404 && code === 'feature_unavailable') {
    // Core switched the engine off mid-challenge, or refused a sessionless code's bearer: today's resend, in the same tap.
    Object.assign(state, { mode: 'legacy', sessionless: false, delivery: null, serverChannel: null, smsFallback: false, block: null, usedUp: false, newCodeSeen: false });
    return done({ effect: 'fallbackSend', poll: 'stop' });
  }
  if (code === 'resend_too_soon') {
    const at = parseResendTime(body);
    if (at !== null) setResendAt(state, at, prev.delivery?.resendAt, receivedAtMs);
    // Core is the authority, and on a clock ahead of it the countdown already reads 0.
    state.retryUntilMs = receivedAtMs + retryAfterSeconds(answer.clock.retryAfter) * 1000;
    return done();
  }
  if (code === 'send_in_progress') {
    if (state.delivery) state.delivery.status = 'pending';
    if (state.usedUp) state.newCodeSeen = true;
    if (state.sendInProgressCount >= MAX_SEND_IN_PROGRESS_BUDGETS) {
      // The code's last budget is spent: no poll, so nothing busy to clear; the line reads unknown.
      state.pollStopped = true;
      return done({ poll: 'stop' });
    }
    Object.assign(state, { inProgress: true, sendInProgressCount: state.sendInProgressCount + 1, pollStopped: false });
    return done({ poll: 'start' });
  }
  if (status === 502 && code === 'send_failed') {
    state.error = { key: 'contact.error.sendFailed', serverMessage: null, source: 'engine' };
    if (!isEngineAnswer(body)) return done();
    storeDelivery(state, body, receivedAtMs);
    return done({ poll: pollRule(state) });
  }
  const rule = resendRefusal(status, body, answer.clock.retryAfter);
  if (rule.block !== undefined) state.block = rule.block;
  if (rule.needsFreshSend) state.needsFreshSend = true;
  const waitUntilMs = rule.waitSeconds ? receivedAtMs + rule.waitSeconds * 1000 : null;
  if (rule.errorKey) state.error = { key: rule.errorKey, serverMessage: rule.serverMessage ?? null, source: 'engine' };
  if (rule.wait === 'retryAfter') state.retryUntilMs = receivedAtMs + retryAfterSeconds(answer.clock.retryAfter) * 1000;
  if (rule.wait === 'rateLimited') state.retryUntilMs = waitUntilMs ?? receivedAtMs + RATE_LIMITED_WAIT_MS;
  if (rule.wait === 'catchAll') state.retryUntilMs = receivedAtMs + CATCH_ALL_WAIT_MS;
  return done({ effect: rule.effect, poll: rule.poll });
}
