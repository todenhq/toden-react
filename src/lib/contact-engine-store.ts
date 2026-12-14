import { deliveryFrom, isEngineAnswer, stringField } from './contact-engine-answer';
import { offsetMs, RESEND_COOLDOWN_CAP_MS } from './resend-countdown';
import type {
  EngineAnswer,
  EngineBody,
  EngineEffect,
  EnginePoll,
  EngineState,
  EngineStep,
} from './contact-engine-types';

// ─── Writes the reducer shares across send, resend and status answers ───────
//
// Each helper takes a fresh copy of the state (the caller's own) and changes
// it in place, so the reducer modules read as a list of rules.

export function step(
  state: EngineState,
  out: { effect?: EngineEffect; poll?: EnginePoll; clearCode?: boolean; requestId?: EngineStep['requestId'] } = {},
): EngineStep {
  return {
    state,
    effect: out.effect ?? 'none',
    poll: out.poll ?? 'keep',
    clearCode: out.clearCode ?? false,
    requestId: out.requestId ?? 'none',
  };
}

export const bodyOf = (answer: EngineAnswer): EngineBody | null => (answer.kind === 'http' ? answer.body : null);

/** Every HTTP answer teaches the offset when its `Date` is readable; the last readable one wins. */
export function learnOffset(state: EngineState, answer: EngineAnswer): void {
  if (answer.kind !== 'http') return;
  const offset = offsetMs(answer.clock);
  if (offset !== null) state.offsetMs = offset;
}

/**
 * Replaces the delivery from a body that carries one. A new resend time moves
 * the cap to this receipt plus 30 s; a repeat of the stored time keeps the
 * earlier cap, so a poll repeating it does not push the countdown out.
 */
export function storeDelivery(state: EngineState, body: EngineBody | null, receivedAtMs: number): void {
  if (!isEngineAnswer(body)) return;
  const next = deliveryFrom(body);
  if (next.sendCount === null && state.delivery) next.sendCount = state.delivery.sendCount;
  const previous = state.delivery?.resendAt;
  state.delivery = next;
  setResendAt(state, next.resendAt, previous, receivedAtMs);
  if (state.usedUp && next.status === 'pending') state.newCodeSeen = true;
}

/** Stores a resend time and its cap (see storeDelivery). */
export function setResendAt(
  state: EngineState,
  next: string | null | undefined,
  previous: string | null | undefined,
  receivedAtMs: number,
): void {
  if (state.delivery) state.delivery.resendAt = next;
  if (typeof next === 'string' && !(next === previous && state.capAtMs !== null)) {
    state.capAtMs = receivedAtMs + RESEND_COOLDOWN_CAP_MS;
  }
}

export function storeExpiry(state: EngineState, body: EngineBody | null): void {
  const expiresAt = stringField(body, 'expiresAt');
  if (expiresAt !== null) state.expiresAt = expiresAt;
}

/**
 * A used-up code unlocks once an answer shows a NEWER code that Core promoted
 * (accepted or unknown): a promotion resets the attempt budget. A resend 200
 * names an attempt made after the use-up. `sendCount` is not used: it can go down.
 */
export function unlockIfPromoted(state: EngineState, resend200: boolean): void {
  if (!state.usedUp || !state.delivery) return;
  if (resend200) state.newCodeSeen = true;
  const promoted = state.delivery.status === 'accepted' || state.delivery.status === 'unknown';
  if (promoted && state.newCodeSeen) {
    state.usedUp = false;
    state.newCodeSeen = false;
  }
}

/**
 * Whether a poll stopped by a detach may restart on attach: engine mode, a
 * challenge, not stopped by its budget, and a send Core is still making or a
 * delivery still pending or unknown (round 8, QA7-02). Reads only.
 */
export const wantsPoll = (state: EngineState): boolean =>
  state.mode === 'engine' && state.challengeId !== null && !state.pollStopped && (state.inProgress || deliveryOpen(state));

/**
 * A WhatsApp code Core may still text instead: its automatic SMS fallback
 * (E2E K-WEB-SMS-SWITCH). `accepted` means WhatsApp took the message, not
 * that it arrived, and Core texts the code by itself when no delivery report
 * comes in time. Until a status read names SMS the step keeps asking, with
 * backoff (`WHATSAPP_WATCH_DELAYS_MS`), so it can say so and drop "Text me
 * instead" before the person asks for a second SMS.
 */
export const watchesWhatsapp = (state: EngineState): boolean =>
  state.mode === 'engine' && state.serverChannel === 'whatsapp' && !state.smsFallback;

/** The delivery may still change: pending, unknown, or a WhatsApp code Core may still text instead. */
export const deliveryOpen = (state: EngineState): boolean =>
  state.delivery?.status === 'pending' || state.delivery?.status === 'unknown' ||
  (state.delivery?.status === 'accepted' && watchesWhatsapp(state));

/** Poll while the stored status is still open (`deliveryOpen`). */
export function pollRule(state: EngineState): EnginePoll {
  const open = deliveryOpen(state);
  if (open) state.pollStopped = false;
  return open ? 'start' : 'stop';
}

/**
 * A status poll that shows Core texted a WhatsApp code by itself (its SMS
 * fallback): the poll names SMS, or one more code went out, since Core sends
 * every code after the first by SMS. Only WhatsApp to SMS: a sandbox answer
 * says `test`, never a reason to move the other way.
 */
export function noteSmsFallback(state: EngineState, body: EngineBody | null, sentBefore: number | null): void {
  if (state.serverChannel !== 'whatsapp') return;
  const sent = state.delivery?.sendCount ?? null;
  const moreSent = sent !== null && sentBefore !== null && sent > sentBefore;
  if (stringField(body, 'deliveryChannel') !== 'sms' && !moreSent) return;
  state.serverChannel = 'sms';
  state.smsFallback = true;
}
