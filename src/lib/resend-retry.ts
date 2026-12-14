import type { PollTimers } from './challenge-poller';

// ─── The resend's one automatic retry, and a check in flight ────────────────
//
// When Core did not answer a resend, the same id goes again once, 1 s later.
// A code the person finished typing meanwhile is checked at once, and the
// retry never goes beside that check: it looks again every second and goes as
// soon as no check is out. A check that hangs must not hold the step either,
// so 15 s after the retry fell due it is dropped instead; the id is then kept
// for the next tap, for 60 s from the drop (lib/contact-request-id.ts). One
// rule in all three SDKs (round 3, decision 3; vectors R20c to R20f).

/** Wait before the one automatic retry when Core did not answer a resend. */
export const RESEND_RETRY_DELAY_MS = 1000;
/** How long the retry may wait behind a check, counted from when it fell due. */
export const RETRY_BEHIND_CHECK_MAX_MS = 15_000;

export interface ResendRetry {
  /** The retry is still waiting (scheduled, or waiting behind a check). */
  pending(): boolean;
  cancel(): void;
}

export function scheduleResendRetry(opts: {
  timers: PollTimers;
  now: () => number;
  /** A send or check of the step is in flight. */
  checkOut: () => boolean;
  /** Attempt 2, with the same id. */
  send: () => void;
  /** Gave up behind a check at `atMs`: nothing is sent. */
  drop: (atMs: number) => void;
}): ResendRetry {
  const { timers, now } = opts;
  const dueAtMs = now() + RESEND_RETRY_DELAY_MS;
  let handle: number | null = null;

  const fire = () => {
    handle = null;
    if (!opts.checkOut()) return opts.send();
    const at = now();
    if (at - dueAtMs >= RETRY_BEHIND_CHECK_MAX_MS) return opts.drop(at);
    handle = timers.set(fire, RESEND_RETRY_DELAY_MS);
  };
  handle = timers.set(fire, RESEND_RETRY_DELAY_MS);

  return {
    pending: () => handle !== null,
    cancel() {
      if (handle !== null) timers.clear(handle);
      handle = null;
    },
  };
}
