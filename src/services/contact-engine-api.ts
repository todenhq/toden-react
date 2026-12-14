import { isRecord } from '../lib/contact-engine-answer';
import type { EngineAnswer, EngineClock } from '../lib/contact-engine-types';
import { recordNetworkFailure } from '../lib/journey';

// ─── Phone code engine calls: resend and delivery status ────────────────────
//
// Two calls Core answers only with its engine on. Neither throws for a
// refusal: each resolves with the answer (status, body, headers as received,
// the local receipt time) so the reducer can read every refusal Core gives.
// They throw only when no HTTP answer arrived at all, or none within
// ENGINE_CALL_TIMEOUT_MS. The response is parsed
// by api.ts's own `handleResponse`, so a refusal is the same error object the
// rest of the SDK sees. Cross-origin browsers usually cannot read `Date` or
// `Retry-After` (Core does not expose them), which the countdown allows for.

type Parse = <T>(res: Response) => Promise<T>;

/** An error thrown by `handleResponse`, recognised by shape so this module does not import api.ts. */
interface ApiRefusal {
  statusCode: number;
  body?: Record<string, unknown>;
}

function isApiRefusal(err: unknown): err is ApiRefusal {
  return isRecord(err) && typeof err.statusCode === 'number';
}

const noHeaders = (receivedAtMs: number): EngineClock => ({ date: null, retryAfter: null, receivedAtMs });

/** A thrown first send as an engine answer. `contactSend` surfaces no headers, so the clock has none. */
export function answerFromSendError(err: unknown, receivedAtMs: number): EngineAnswer {
  if (isApiRefusal(err)) {
    return { kind: 'http', status: err.statusCode, body: err.body ?? null, clock: noHeaders(receivedAtMs), error: err };
  }
  return { kind: 'transport', clock: noHeaders(receivedAtMs), error: err };
}

/** A successful first send as an engine answer. */
export function answerFromSendBody(body: unknown, receivedAtMs: number): EngineAnswer {
  return { kind: 'http', status: 200, body: isRecord(body) ? body : null, clock: noHeaders(receivedAtMs), error: null };
}

export interface ContactResendBody {
  challengeId: string;
  sessionId?: string;
  /** One per tap; reused only when Core did not answer (lib/contact-request-id.ts). */
  clientRequestId: string;
  /** "Text me instead": resend the same challenge's code by SMS. Never WhatsApp, which needs a fresh opt-in. */
  switchTo?: 'sms';
  /** A sessionless code's bearer, from the send that created it (4.9.0). Never with a session. */
  resendToken?: string;
  /** With `resendToken`: the length the send asked for, since Core reads a sessionless code's settings from the body. */
  codeLength?: number;
}

/** The header a sessionless code's status read carries its bearer in (never the URL, which proxies log). */
export const CHALLENGE_TOKEN_HEADER = 'X-Toden-Challenge-Token';

/**
 * How long a call may wait for its whole answer, body included. A stalled
 * connection (a captive portal, a half-open socket) then rejects like any lost
 * answer, so the resend gets its one same-id retry instead of showing busy for
 * ever (review M5-SEC-04). Core replays a reused id, so the retry is safe.
 */
export const ENGINE_CALL_TIMEOUT_MS = 15_000;

export function createContactEngineApi(base: string, headers: Record<string, string>, parse: Parse) {
  async function call(url: string, init: RequestInit, journey = false): Promise<EngineAnswer> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ENGINE_CALL_TIMEOUT_MS);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal, headers: { ...headers, ...init.headers } }).catch(
        (err: unknown) => {
          // A resend that never reached Core is on the journey, as api.ts `reach` records a legacy one (4.5.0).
          if (journey) recordNetworkFailure(err);
          throw err;
        },
      );
      // Read before the body: the receipt time and headers belong to the answer.
      const clock: EngineClock = {
        date: res.headers.get('date'),
        retryAfter: res.headers.get('retry-after'),
        receivedAtMs: Date.now(),
      };
      try {
        const body = await parse<unknown>(res);
        return { kind: 'http', status: res.status, body: isRecord(body) ? body : null, clock, error: null };
      } catch (err) {
        if (!isApiRefusal(err)) throw err;
        return { kind: 'http', status: err.statusCode, body: err.body ?? null, clock, error: err };
      }
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    /** Resend the code for a challenge the engine opened. */
    contactResend(body: ContactResendBody): Promise<EngineAnswer> {
      return call(`${base}/contact/resend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }, true);
    },

    /** How the code's delivery stands. Read-only: safe to repeat. `challengeToken`: a sessionless code's bearer. */
    contactChallengeStatus(challengeId: string, sessionId?: string, challengeToken?: string): Promise<EngineAnswer> {
      const query = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
      const init: RequestInit = challengeToken
        ? { method: 'GET', headers: { [CHALLENGE_TOKEN_HEADER]: challengeToken } }
        : { method: 'GET' };
      return call(`${base}/contact/challenges/${encodeURIComponent(challengeId)}${query}`, init);
    },
  };
}

export type ContactEngineApi = ReturnType<typeof createContactEngineApi>;
