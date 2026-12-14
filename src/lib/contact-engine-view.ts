import { channelFromServer } from './contact-engine-answer';
import { engineErrorText, type EngineCopy } from './contact-engine-copy';
import { keptRequestId } from './contact-request-id';
import { waitPhrase } from './contact-rate-limit';
import { countdownSeconds, parseIsoTime, remainingMs } from './resend-countdown';
import type {
  DeliveryStatus,
  EnginePrimary,
  EngineState,
  EngineView,
  ResendState,
  ResendTap,
} from './contact-engine-types';

// ─── What the screen shows for an engine state ──────────────────────────────
//
// One pure read of the reducer's state at a moment in time (`nowMs`, local
// clock). The rules run in order: what the delivery reads as, whether resend
// can happen and when, then the primary action, the field, and the words.

const CAN_RESEND: readonly ResendState[] = ['ready', 'countdown', 'retryWait', 'busy'];

export const canStillResend = (resend: ResendState): boolean => CAN_RESEND.includes(resend);

function shownDelivery(state: EngineState): DeliveryStatus | null {
  const d = state.delivery;
  if (state.mode !== 'engine' || !d || state.block === 'gone') return null;
  // A pending left behind by a stopped poll: we could not confirm delivery.
  return d.status === 'pending' && state.pollStopped ? 'unknown' : d.status;
}

/** The resend control's state and, while waiting, how long is left. */
function resendOf(state: EngineState, nowMs: number): { resend: ResendState; remaining: number } {
  if (state.challengeId === null) return { resend: 'none', remaining: 0 };
  if (state.mode === 'legacy') return { resend: 'legacy', remaining: 0 };
  if (state.block !== null || state.delivery?.resendAt === null) return { resend: 'hidden', remaining: 0 };
  if (state.inProgress || state.retryPending) return { resend: 'busy', remaining: 0 };
  const countdown = remainingMs(state.delivery?.resendAt, nowMs, state.offsetMs, state.capAtMs);
  const retry = Math.max(0, state.retryUntilMs - nowMs);
  if (Math.max(countdown, retry) <= 0) return { resend: 'ready', remaining: 0 };
  return countdown >= retry ? { resend: 'countdown', remaining: countdown } : { resend: 'retryWait', remaining: retry };
}

/**
 * How long until the code on screen expires, by Core's clock (the offset the
 * countdown uses), or null when no expiry applies (legacy mode, no code, a
 * code that is gone, or no `expiresAt`). The step shows no expiry timer, only
 * the resend countdown; at zero one line says the code has expired.
 */
export function msUntilExpiry(state: EngineState, nowMs: number): number | null {
  if (state.mode !== 'engine' || state.challengeId === null || state.block === 'gone') return null;
  const at = parseIsoTime(state.expiresAt);
  return at === null ? null : at - (nowMs + state.offsetMs);
}

function primaryOf(state: EngineState, resend: ResendState, expired: boolean): EnginePrimary {
  if (state.challengeId === null) return 'send';
  if (state.mode === 'legacy') return 'verify';
  if (state.needsFreshSend) return 'sendNew';
  if (state.usedUp) return canStillResend(resend) ? 'resendNew' : 'sendNew';
  // Expired with no resend left: the primary sends a new code.
  if (expired && resend === 'hidden') return 'sendNew';
  if (state.delivery?.status === 'failed' && resend === 'hidden') return 'sendNew';
  return 'verify';
}

/** Core's `delivery.reason` values the SDK has its own words for; any other reads as a plain failure. */
const FAILED_REASONS: Readonly<Record<string, string>> = {
  sms_fallback_refused: 'failedFallbackRefused',
};

/**
 * The line's advice names the control on screen: Resend, or the "Send a new code" primary (M5R2-01).
 * `unknown` never says the code failed: during Core's grace period after a refused fallback, and once
 * the SDK stops asking, the code may still arrive and still verifies, so the line says so (and names
 * WhatsApp for a WhatsApp code). Only a used-up code, whose field is locked, keeps "send a new code".
 */
function statusKeyOf(
  state: EngineState, delivery: DeliveryStatus | null, resend: ResendState, primary: EnginePrimary, expired: boolean,
): string | null {
  if (expired) return 'contact.delivery.expired';
  if (delivery === null) return null;
  // Nothing on the happy path; a code Core texted instead of WhatsApp is said once.
  if (delivery === 'pending' || delivery === 'accepted') return state.smsFallback ? 'contact.delivery.smsFallbackSent' : null;
  const suffix = resend === 'hidden' ? 'NoResend' : primary === 'resendNew' ? 'SendNew' : '';
  if (delivery === 'failed') {
    const base = FAILED_REASONS[state.delivery?.reason ?? ''] ?? 'failed';
    return `contact.delivery.${base}${suffix}`;
  }
  if (suffix === 'SendNew') return 'contact.delivery.unknownSendNew';
  const onWhatsapp = channelFromServer(state.serverChannel) === 'whatsapp' && !state.smsFallback;
  return `contact.delivery.unknown${onWhatsapp ? 'Whatsapp' : ''}${suffix}`;
}

const NOTE_KEYS: Readonly<Record<string, string>> = {
  limit: 'contact.delivery.resendLimit',
  paused: 'contact.delivery.resendPaused',
};

function tapOf(state: EngineState, resend: ResendState, nowMs: number): ResendTap {
  if (state.challengeId !== null && state.mode === 'legacy') return 'legacySend';
  if (resend !== 'ready') return 'none';
  return keptRequestId(state, nowMs) ? 'resendSameId' : 'resend';
}

/** The error as it reads now: a send limit's wait counts down, and is gone once it is over. */
function errorNow(state: EngineState, nowMs: number): { error: EngineState['error']; waitSeconds: number | null; count?: number } {
  const error = state.error;
  if (!error || error.waitUntilMs == null) return { error, waitSeconds: null };
  const waitSeconds = countdownSeconds(Math.max(0, error.waitUntilMs - nowMs));
  if (waitSeconds <= 0) return { error: null, waitSeconds: null };
  const phrase = waitPhrase(waitSeconds);
  return { error: { ...error, key: phrase.key }, waitSeconds, count: phrase.count };
}

export function engineView(state: EngineState, ctx: { nowMs: number; copy?: EngineCopy }): EngineView {
  const untilExpiry = msUntilExpiry(state, ctx.nowMs);
  const expired = untilExpiry !== null && untilExpiry <= 0;
  const timed = resendOf(state, ctx.nowMs);
  // An expired code opens Resend at once: there is nothing left to wait for.
  const { resend, remaining } = expired && timed.resend === 'countdown' ? { resend: 'ready' as const, remaining: 0 } : timed;
  const delivery = shownDelivery(state);
  const primary = primaryOf(state, resend, expired);
  const codeField = state.challengeId === null
    ? 'none'
    : primary === 'sendNew' || primary === 'resendNew' ? 'disabled' : 'enabled';
  const waiting = resend === 'countdown' || resend === 'retryWait';
  const shownError = errorNow(state, ctx.nowMs);
  const copy = shownError.count === undefined ? ctx.copy : { ...ctx.copy, vars: { ...ctx.copy?.vars, count: shownError.count } };
  return {
    mode: state.mode,
    challengeId: state.challengeId,
    channel: state.mode === 'engine' ? channelFromServer(state.serverChannel) : 'requested',
    smsFallback: state.mode === 'engine' && state.smsFallback,
    textInsteadOpen: state.mode !== 'engine' || (!state.smsFallback && resend !== 'hidden'),
    delivery,
    statusKey: statusKeyOf(state, delivery, resend, primary, expired),
    expired,
    resend,
    resendSeconds: waiting ? countdownSeconds(remaining) : null,
    // The notes ask for the last code, so only while it can be typed.
    resendNoteKey: codeField === 'enabled' && state.block && !expired ? NOTE_KEYS[state.block] ?? null : null,
    resendTap: tapOf(state, resend, ctx.nowMs),
    errorKey: shownError.error?.key ?? null,
    errorText: engineErrorText(shownError.error, copy),
    errorWaitSeconds: shownError.waitSeconds,
    primary,
    codeField,
    expiresAt: state.block === 'gone' ? null : state.expiresAt,
    codeLength: state.codeLength,
  };
}
