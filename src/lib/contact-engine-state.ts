import {
  errorCode, integerField, isEngineAnswer, isEngineSendFailure, isSessionlessEngineAnswer, isRecord, resendTokenOf, stringField,
} from './contact-engine-answer';
import { sendRefusalError } from './contact-engine-refusals';
import { resendAnswered, resendStarted } from './contact-engine-resend';
import {
  bodyOf, deliveryOpen, learnOffset, noteSmsFallback, pollRule, step, storeDelivery, storeExpiry, unlockIfPromoted,
} from './contact-engine-store';
import { canStillResend, engineView } from './contact-engine-view';
import { dropKeptRequestId } from './contact-request-id';
import {
  initialEngineState,
  type EngineAnswer,
  type EngineContext,
  type EngineEvent,
  type EngineState,
  type EngineStep,
} from './contact-engine-types';

// ─── The phone code engine's reducer ────────────────────────────────────────
//
// `engineStep(state, event, ctx)` turns one server answer into the next client
// state plus what the hook must do (clear the field, start or stop polling,
// fall back to today's resend, end the session). Legacy answers (no `delivery`
// and no sessionless `resendToken`) land in legacy mode, which renders exactly
// as 4.5.0. The full table is
// pinned, row by row, by sdk-flutter/test/contact_engine_vectors.json, which the
// React Native and Flutter reducers read too.

export { initialEngineState };

const ENDS_SESSION = new Set(['session_declined', 'session_cancelled']);

/** What the hook stamps on a status request, so an answer from before a later tap is dropped. */
export const engineGeneration = (state: EngineState): number => state.generation;

/**
 * The poll budget's key (design 4.1): a new challenge or a resent code gets
 * its own ten polls, and so do the first three 409 `send_in_progress` answers
 * for a code, so a resend still under way at Core is followed, at most 40
 * polls per code, plus at most one per key after a leave or replay left a call
 * unanswered (lib/challenge-poller.ts). A replayed send keeps the key.
 */
export const pollBudgetKey = (state: EngineState): string =>
  `${state.challengeId}#${state.codeEpoch}#${state.sendInProgressCount}`;

/**
 * A check's answer is about an older code when a resent code landed while it
 * was out: Core reset the attempts when it promoted that code, so a "used up"
 * answer for the old one must not lock the new one (round 4, decision 1).
 */
export const isStaleCheck = (state: EngineState, checkedEpoch: number): boolean => checkedEpoch < state.codeEpoch;

const copyOf = (state: EngineState): EngineState => ({
  ...state,
  delivery: state.delivery ? { ...state.delivery } : null,
});

/** A send answer naming the challenge already on screen: Core replayed it, nothing new went out. */
function replay(state: EngineState, answer: EngineAnswer): EngineStep {
  const body = bodyOf(answer);
  storeDelivery(state, body, answer.clock.receivedAtMs);
  storeExpiry(state, body);
  state.inProgress = false;
  unlockIfPromoted(state, false);
  const view = engineView(state, { nowMs: answer.clock.receivedAtMs });
  const key = view.codeField === 'enabled' && state.delivery?.status !== 'failed'
    ? 'contact.error.codeAlreadySent'
    : canStillResend(view.resend) ? 'contact.error.resendInstead' : 'contact.error.sendNotYet';
  state.error = { key, serverMessage: null, source: 'engine' };
  return step(state, { poll: pollRule(state) });
}

/**
 * A sessionless code (4.9.0) arrives with no `delivery`: it reads as pending, and the resend control waits
 * (busy) for the first status read, which carries the bearer and names the real resend time.
 */
function awaitFirstRead(state: EngineState): void {
  state.sessionless = true;
  state.delivery = { status: 'pending', sendCount: null, resendAt: undefined, reason: null };
  state.inProgress = true;
}

function adopt(state: EngineState, answer: EngineAnswer): EngineStep {
  const body = bodyOf(answer);
  const next: EngineState = {
    ...initialEngineState,
    mode: 'engine',
    challengeId: stringField(body, 'challengeId'),
    expiresAt: stringField(body, 'expiresAt'),
    codeLength: integerField(body, 'codeLength'),
    serverChannel: stringField(body, 'deliveryChannel'),
    offsetMs: state.offsetMs,
    codeEpoch: state.codeEpoch + 1,
    generation: state.generation,
  };
  storeDelivery(next, body, answer.clock.receivedAtMs);
  if (isSessionlessEngineAnswer(body)) awaitFirstRead(next);
  return step(next, { poll: pollRule(next), clearCode: true });
}

function legacy(state: EngineState, answer: EngineAnswer): EngineStep {
  const body = bodyOf(answer);
  const next: EngineState = {
    ...initialEngineState,
    challengeId: stringField(body, 'challengeId'),
    expiresAt: stringField(body, 'expiresAt'),
    codeLength: integerField(body, 'codeLength'),
    offsetMs: state.offsetMs,
    codeEpoch: state.codeEpoch + 1,
    generation: state.generation,
  };
  return step(next, { poll: 'stop', clearCode: true });
}

function sendAnswered(prev: EngineState, answer: EngineAnswer, ctx: EngineContext): EngineStep {
  const state = copyOf(prev);
  state.generation += 1;
  state.inProgress = false;
  if (answer.kind === 'transport') {
    state.error = sendRefusalError(answer, ctx);
    return step(state);
  }
  const code = errorCode(answer.body);
  if (code !== null && ENDS_SESSION.has(code)) return step(prev, { effect: 'endSession' });
  learnOffset(state, answer);
  const ok = answer.status >= 200 && answer.status < 300;
  const sessionless = !ctx.previewMode && ok && isSessionlessEngineAnswer(answer.body);
  const engine = sessionless || (!ctx.previewMode
    && ((ok && isEngineAnswer(answer.body)) || isEngineSendFailure(answer.status, answer.body)));
  const sameChallenge = state.mode === 'engine' && stringField(answer.body, 'challengeId') === state.challengeId;
  // A bearer means Core created the code just now: adopted afresh even under the same id (4.9.0).
  if (engine && sameChallenge && !sessionless) return replay(state, answer);
  // Core's repeat of a sessionless send: the same code, no bearer and no delivery. The bearer held stays.
  if (ok && sameChallenge && state.sessionless && !isRecord(answer.body?.delivery) && resendTokenOf(answer.body) === null) {
    return replay(state, answer);
  }
  if (engine) return adopt(state, answer);
  if (ok) return legacy(state, answer);
  // A refusal keeps whatever challenge is on screen; only the alert changes.
  state.error = sendRefusalError(answer, ctx);
  return step(state);
}

function statusAnswered(prev: EngineState, answer: EngineAnswer, generation: number): EngineStep {
  // Requested before a later tap or send: what it says is out of date.
  if (generation !== prev.generation) return step(prev);
  const state = copyOf(prev);
  if (answer.kind === 'transport') {
    state.inProgress = false;
    return step(state);
  }
  const ok = answer.status >= 200 && answer.status < 300;
  if (ok && stringField(answer.body, 'challengeId') !== state.challengeId) return step(prev);
  state.inProgress = false;
  learnOffset(state, answer);
  if (!ok) {
    // 404, 503 or anything else: stop quietly, never an alert.
    state.pollStopped = true;
    return step(state, { poll: 'stop' });
  }
  const sentBefore = state.delivery?.sendCount ?? null;
  storeDelivery(state, answer.body, answer.clock.receivedAtMs);
  noteSmsFallback(state, answer.body, sentBefore);
  storeExpiry(state, answer.body);
  unlockIfPromoted(state, false);
  const open = deliveryOpen(state);
  const verified = answer.body?.verified === true;
  const dropped = dropKeptRequestId(state);
  return step(dropped ?? state, { poll: !verified && open ? 'keep' : 'stop', requestId: dropped ? 'clear' : 'none' });
}

export function engineStep(state: EngineState, event: EngineEvent, ctx: EngineContext): EngineStep {
  switch (event.type) {
    case 'sendAnswered':
      return sendAnswered(state, event.answer, ctx);
    case 'resendStarted':
      return step(resendStarted(state, event.requestId));
    case 'resendAnswered':
      return resendAnswered(state, event.answer, event.attempt);
    case 'statusAnswered':
      return statusAnswered(state, event.answer, event.generation);
    case 'pollExhausted':
      return step({ ...state, pollStopped: true, inProgress: false }, { poll: 'stop' });
    case 'codeUsedUp': {
      if (state.mode !== 'engine' || state.challengeId === null) return step(state);
      if (event.checkedEpoch !== undefined && isStaleCheck(state, event.checkedEpoch)) return step(state);
      const usedUp = { ...state, usedUp: true, newCodeSeen: false };
      const dropped = dropKeptRequestId(usedUp);
      return step(dropped ?? usedUp, { requestId: dropped ? 'clear' : 'none' });
    }
    case 'retryDropped':
      return step({ ...state, retryPending: false, pendingRequestIdAtMs: event.atMs }, { requestId: 'keep' });
  }
}
