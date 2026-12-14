// ─── The resend countdown, honest on a skewed clock ─────────────────────────
//
// Core names WHEN the next code can be sent; the device clock may disagree.
// The offset from Core's `Date` header corrects it when the header is readable
// (cross-origin browsers usually cannot read it), and the countdown never runs
// past 30 s from the answer's receipt: Core never names a time further out than
// its own clock plus its 30 s cooldown, so that bound holds whatever the device
// says. Pure functions; vectors in contact_engine_vectors.json `countdown`.

/** Core's cooldown; the countdown never runs past receipt plus this. */
export const RESEND_COOLDOWN_CAP_MS = 30_000;
/** Wait after a refusal without a usable `Retry-After`. */
export const DEFAULT_RETRY_AFTER_SECONDS = 5;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const IMF_FIXDATE =
  /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), (\d{2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT$/;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

/** An HTTP `Date` in IMF-fixdate form, as epoch ms; anything else is null. The weekday is not checked. */
export function parseHttpDate(raw: string | null | undefined): number | null {
  if (typeof raw !== 'string') return null;
  const m = IMF_FIXDATE.exec(raw.trim());
  if (!m) return null;
  return Date.UTC(Number(m[4]), MONTHS.indexOf(m[3]!), Number(m[2]), Number(m[5]), Number(m[6]), Number(m[7]));
}

/** An ISO-8601 time from Core, as epoch ms; anything else is null. */
export function parseIsoTime(raw: unknown): number | null {
  if (typeof raw !== 'string' || !ISO_TIME.test(raw)) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

/** Server clock minus local clock at receipt, or null when the `Date` header was unreadable. */
export function offsetMs(clock: { date: string | null; receivedAtMs: number }): number | null {
  const server = parseHttpDate(clock.date);
  return server === null ? null : server - clock.receivedAtMs;
}

/** What is left of the wait, floored at 0. An unparseable or absent time is ready. */
export function remainingMs(
  resendAt: string | null | undefined,
  nowMs: number,
  offset: number,
  capAtMs: number | null,
): number {
  const at = parseIsoTime(resendAt);
  let left = at === null ? 0 : at - (nowMs + offset);
  if (capAtMs !== null) left = Math.min(left, capAtMs - nowMs);
  return Math.max(0, left);
}

export const countdownSeconds = (remaining: number): number => Math.ceil(remaining / 1000);

/** `m:ss` with unpadded minutes, or null when nothing is left. */
export function countdownLabel(seconds: number | null): string | null {
  if (seconds === null || seconds <= 0) return null;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** `Retry-After` in whole seconds, clamped to 1..60; anything else (the date form included) is 5. */
export function retryAfterSeconds(raw: string | null | undefined): number {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!/^\d+$/.test(value)) return DEFAULT_RETRY_AFTER_SECONDS;
  return Math.min(60, Math.max(1, Number(value)));
}
