import { parseIsoTime } from './resend-countdown';
import type { DeliveryStatus, EngineBody, EngineDelivery } from './contact-engine-types';

// ─── The edge schema for engine answers ─────────────────────────────────────
//
// Everything Core says about a phone code passes through these guards before
// the reducer reads it, so nothing past this file casts a body. The test for
// engine mode is `delivery` being a JSON object, or (4.9.0) a sessionless
// send's well-formed `resendToken`: anything else is today's behaviour.

const STATUSES: readonly DeliveryStatus[] = ['pending', 'accepted', 'unknown', 'failed'];

/** `invalid_destination` reasons whose server message the SDK shows (5.2). */
export const ENGINE_REASONS: Readonly<Record<string, string>> = {
  country_not_supported: 'contact.error.countryNotSupported',
  number_type_not_supported: 'contact.error.numberTypeNotSupported',
};

export function isRecord(value: unknown): value is EngineBody {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether a body carries the engine's `delivery` object. */
export function isEngineAnswer(body: unknown): body is EngineBody & { delivery: EngineBody } {
  return isRecord(body) && isRecord(body.delivery);
}

/** The shape Core gives a sessionless code's bearer (`resendToken`, routes/sdk/contact-engine-sessionless.ts). */
const RESEND_TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

/**
 * The bearer a sessionless send handed out, when the body carries a well-formed one. Only the send that
 * created the code carries it; a repeat of that send does not. Held in memory by the driver, never in state.
 */
export function resendTokenOf(body: unknown): string | null {
  if (!isRecord(body)) return null;
  const token = body.resendToken;
  return typeof token === 'string' && RESEND_TOKEN.test(token) ? token : null;
}

/**
 * A sessionless send's answer that opens the engine (4.9.0): no `delivery` (Core gives none without a
 * session), but a challenge and its bearer, which unlocks resend, "Text me instead" and the delivery reads.
 */
export function isSessionlessEngineAnswer(body: unknown): boolean {
  return isRecord(body) && !isRecord(body.delivery) && typeof body.challengeId === 'string' && resendTokenOf(body) !== null;
}

/** A first-send 502 that still names the challenge it opened. */
export function isEngineSendFailure(status: number, body: unknown): boolean {
  return status === 502 && isRecord(body) && body.error === 'send_failed'
    && typeof body.challengeId === 'string' && isEngineAnswer(body);
}

export function stringField(body: EngineBody | null, key: string): string | null {
  const value = body?.[key];
  return typeof value === 'string' ? value : null;
}

export function integerField(body: EngineBody | null, key: string): number | null {
  const value = body?.[key];
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

/** Core's error code, when the body names one. */
export function errorCode(body: EngineBody | null): string | null {
  return stringField(body, 'error');
}

/**
 * The resend time: `delivery.resendAvailableAt`, else the top-level copy.
 * Absent stays `undefined` (ready); `null` means no further code.
 */
export function resendAtFrom(body: EngineBody & { delivery: EngineBody }): string | null | undefined {
  const pick = (source: EngineBody) => {
    const value = source.resendAvailableAt;
    return typeof value === 'string' || value === null ? value : undefined;
  };
  if ('resendAvailableAt' in body.delivery) return pick(body.delivery);
  if ('resendAvailableAt' in body) return pick(body);
  return undefined;
}

/** The delivery as the client keeps it. A status Core does not send today reads as `unknown`. */
export function deliveryFrom(body: EngineBody & { delivery: EngineBody }): EngineDelivery {
  const raw = body.delivery;
  const status = STATUSES.find((s) => s === raw.status) ?? 'unknown';
  const count = raw.sendCount;
  return {
    status,
    sendCount: typeof count === 'number' && Number.isFinite(count) ? count : null,
    resendAt: resendAtFrom(body),
    reason: typeof raw.reason === 'string' && raw.reason !== '' ? raw.reason : null,
  };
}

/** The server's channel label, mapped; anything unrecognised shows the channel the person picked. */
export function channelFromServer(raw: unknown): 'sms' | 'whatsapp' | 'requested' {
  if (raw === 'sms' || raw === 'test') return 'sms';
  if (raw === 'whatsapp') return 'whatsapp';
  return 'requested';
}

/** A 429 `resend_too_soon` time, when it is one Core could send (ISO); otherwise null. */
export function parseResendTime(body: EngineBody | null): string | null {
  const at = stringField(body, 'resendAvailableAt');
  return at !== null && parseIsoTime(at) !== null ? at : null;
}
