import { sendErrorKey } from './contact-errors';
import { ENGINE_REASONS, errorCode, stringField } from './contact-engine-answer';
import { isRateLimitCode, rateLimitCopy, rateLimitWaitSeconds } from './contact-rate-limit';
import type { EngineAnswer, EngineBlock, EngineContext, EngineEffect, EngineError, EnginePoll } from './contact-engine-types';

// ─── What each refusal means for the step ───────────────────────────────────
//
// The resend refusals Core can give, as data: which control to hide, which
// words to show, how long to wait before the person may tap again. Rows that
// change the delivery itself (200, 502, 409 send_in_progress, 429
// resend_too_soon, 404 feature_unavailable) are handled in the resend reducer.

export interface ResendRefusal {
  block?: EngineBlock;
  /** The challenge is gone: only a fresh `/contact/send` can help. */
  needsFreshSend?: boolean;
  errorKey?: string;
  /** Core's own sentence may be shown for this key (5.2). */
  serverMessage?: string | null;
  /** How long Resend waits: `Retry-After`, the 30 s rate-limit wait (or Core's own wait, `waitSeconds`), or the 5 s catch-all. */
  wait?: 'retryAfter' | 'rateLimited' | 'catchAll';
  /** A send limit's known wait: Resend counts down to it. */
  waitSeconds?: number | null;
  effect?: EngineEffect;
  poll?: EnginePoll;
}

const GONE: Readonly<Record<string, ResendRefusal>> = {
  challenge_not_found: { errorKey: 'contact.error.codeInvalid' },
  challenge_verified: { errorKey: 'contact.error.codeAlreadyUsed' },
  challenge_expired: { errorKey: 'contact.error.codeExpired', effect: 'freshSend' },
};

const BLOCKS: Readonly<Record<string, EngineBlock>> = {
  resend_limit_reached: 'limit',
  resend_paused: 'paused',
};

function rateLimited(reason: string | null, waitSeconds: number | null): ResendRefusal {
  // The organisation's daily budget does not come back today: hide resend.
  if (reason === 'budget_exhausted') return { block: 'paused' };
  // The limits could not be read: an outage, not the person's doing.
  if (reason === 'limits_unavailable') return { errorKey: 'contact.error.generic', wait: 'rateLimited' };
  // Resend counts Core's wait down itself, so the words name no time: one timer on screen.
  const copy = rateLimitCopy(reason, null, 'phone');
  const known = rateLimitCopy(reason, waitSeconds, 'phone').waitSeconds;
  return { errorKey: copy.key, wait: 'rateLimited', waitSeconds: known };
}

/** The rule for a resend refusal from Core (any answer with an `error` the special rows did not take). */
export function resendRefusal(status: number, body: Record<string, unknown> | null, retryAfter: string | null = null): ResendRefusal {
  const code = errorCode(body) ?? '';
  const gone = GONE[code];
  if (gone && (code !== 'challenge_not_found' || status === 404)) {
    return { ...gone, block: 'gone', needsFreshSend: true, poll: 'stop' };
  }
  if (BLOCKS[code]) return { block: BLOCKS[code] };
  if (isRateLimitCode(code)) return rateLimited(stringField(body, 'reason'), rateLimitWaitSeconds(body, retryAfter));
  const reasonKey = ENGINE_REASONS[stringField(body, 'reason') ?? ''];
  if (status === 400 && code === 'invalid_destination' && reasonKey) {
    return { block: 'destination', errorKey: reasonKey, serverMessage: stringField(body, 'message') };
  }
  if (status === 503 && code === 'engine_unavailable') {
    return { errorKey: 'contact.error.engineUnavailable', serverMessage: stringField(body, 'message'), wait: 'retryAfter' };
  }
  return { errorKey: 'contact.error.generic', wait: 'catchAll' };
}

/**
 * The error for a refused (or unanswered) send. A phone number the engine
 * cannot reach shows Core's sentence; every other refusal keeps today's
 * describer, so the first-send copy is 4.5.0's exactly.
 */
export function sendRefusalError(answer: EngineAnswer, ctx: EngineContext): EngineError {
  if (answer.kind === 'http' && ctx.contactChannel !== 'email' && errorCode(answer.body) === 'invalid_destination') {
    const key = ENGINE_REASONS[stringField(answer.body, 'reason') ?? ''];
    if (key) return { key, serverMessage: stringField(answer.body, 'message'), source: 'engine' };
  }
  if (answer.kind === 'http' && ctx.contactChannel !== 'email' && answer.status === 422 && errorCode(answer.body) === 'phone_country_not_supported') {
    return { key: 'contact.error.countryNotSupported', serverMessage: stringField(answer.body, 'message'), source: 'engine' };
  }
  if (answer.kind === 'http' && answer.status === 429 && isRateLimitCode(errorCode(answer.body))) {
    const copy = rateLimitCopy(stringField(answer.body, 'reason'), rateLimitWaitSeconds(answer.body, answer.clock.retryAfter), ctx.contactChannel ?? 'phone');
    const waitUntilMs = copy.waitSeconds === null ? null : answer.clock.receivedAtMs + copy.waitSeconds * 1000;
    return { key: copy.key, serverMessage: null, source: 'engine', waitUntilMs };
  }
  const key = sendErrorKey(answer.error);
  // A refused notice on a WhatsApp-only step: no SMS to offer, so say so plainly.
  if (key === 'contact.error.whatsappNoticeRefused' && ctx.smsOffered === false) {
    return { key: 'contact.error.whatsappNoticeRefusedNoSms', serverMessage: null, source: 'legacy' };
  }
  // WhatsApp cannot reach this number, but the step offers SMS: point to a text message (the row moves to SMS).
  if (key === 'contact.error.whatsappUnavailable' && ctx.contactChannel === 'phone' && ctx.smsOffered === true) {
    return { key: 'contact.error.whatsappUnavailableUseSms', serverMessage: null, source: 'legacy' };
  }
  return { key, serverMessage: null, source: 'legacy' };
}
