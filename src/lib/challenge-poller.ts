// ─── A bounded poll of a code's delivery ────────────────────────────────────
//
// While Core cannot yet say whether a code arrived (`pending` or `unknown`),
// the step asks `GET /contact/challenges/:id` every 3 s, at most 10 times per
// key, plus at most one call after a restart that left one unanswered (below).
// Ticks are chained (the next is scheduled after the previous one resolved),
// so they never overlap. `start()` and `stop()` each bump a run number: a tick
// still fetching when the poller is restarted or stopped finds a different run
// when it resolves and does nothing, so there is only ever one chain.
// The count belongs to a key, not to a start (review M5-SEC-03). The driver's
// key is the reducer's `pollBudgetKey`: challenge, send number and the count
// of 409 `send_in_progress` answers. So a replayed send or a 502 restarts the
// chain under the same key with nothing new sent, and buys no more polls
// (beyond that one call), while a resent code or a resend Core is still
// sending gets ten of its own (round 3, decision 2). A restart for a spent
// key with no call owed (below) fetches nothing and reports
// exhaustion at once, so the line reads "not confirmed", never "sending".
// A skip (another request is out) is not a poll, but only five in a row are
// free: the sixth counts as a used poll, so a stalled request ends the chain
// (round 5, decision 5, M5-SEC5-03). A tick still out when `stop()` runs
// counts as a used poll at once: Core received the call, and the run token
// means its outcome changes nothing here (on a detach the driver also drops
// its answer), so the cap per key holds across any number of leaves (round 8,
// QA7-03). A same-key `start()` counts a tick still out the same way (round 9,
// QA8-02), so replayed sends cannot buy polls either. When that count spent
// the budget, the dropped call's answer is lost, so that start (a replay) or
// the next same-key start (a return) may make one more call, once per key in all (QA8-01): the cap is at most
// `maxPolls`, plus one call after a restart that a leave or replay left
// without an answer. A spent key restarted by `start()` calls `onExhausted`
// synchronously, inside the `start()` call.
// Vectors: contact_engine_vectors.json `poller.scenarios`.

export type PollTick = 'continue' | 'stop' | 'skip';

/** Injected so tests drive the clock; the default wraps `setTimeout`. */
export interface PollTimers {
  set(fn: () => void, ms: number): number;
  clear(handle: number): void;
}

export interface ChallengePoller {
  /** (Re)starts the chain for `key`; a new key gets a fresh count. */
  start(key: string): void;
  stop(): void;
  running(): boolean;
}

export const POLL_INTERVAL_MS = 3000;
export const POLL_MAX = 10;
/**
 * The waits before each poll of a WhatsApp code Core may still text instead
 * (contact-engine-store.ts watchesWhatsapp): 3 s four times, then backing
 * off, 60 s in all over the same 10 polls, past Core's 30 s fallback window.
 */
export const WHATSAPP_WATCH_DELAYS_MS: readonly number[] = [3000, 3000, 3000, 3000, 6000, 6000, 6000, 9000, 9000, 12000];
/** A poll that skips behind another request reschedules this many times in a row; the next skip counts as a poll. */
export const MAX_CONSECUTIVE_POLL_SKIPS = 5;

export const browserTimers: PollTimers = {
  set: (fn, ms) => window.setTimeout(fn, ms),
  clear: (handle) => window.clearTimeout(handle),
};

export function createChallengePoller(opts: {
  /** One poll: `skip` when another request is in flight (not counted), `stop` on a final answer. */
  tick: () => Promise<PollTick>;
  onExhausted: () => void;
  intervalMs?: number;
  /** The wait before the next poll, given the polls already counted; `intervalMs` when absent. */
  intervalFor?: (polled: number) => number;
  maxPolls?: number;
  timers?: PollTimers;
}): ChallengePoller {
  const { tick, onExhausted, intervalMs = POLL_INTERVAL_MS, maxPolls = POLL_MAX } = opts;
  const timers = opts.timers ?? browserTimers;
  let run = 0;
  let count = 0;
  let skips = 0;
  let counting: string | null = null;
  let pending: number | null = null;
  let active = false;
  /** The run whose tick is out now, or -1. */
  let ticking = -1;
  /** The key's last poll was counted unanswered at a stop or restart; `granted` once its one extra call was given. */
  let owed = false;
  let granted = false;

  const clearPending = () => {
    if (pending !== null) timers.clear(pending);
    pending = null;
  };

  const schedule = (token: number) => {
    pending = timers.set(() => {
      pending = null;
      void fire(token);
    }, opts.intervalFor ? opts.intervalFor(count) : intervalMs);
  };

  /** A tick out now is a used poll; under the new run token its outcome changes nothing here. */
  const countOut = () => {
    if (ticking !== run) return;
    ticking = -1;
    count += 1;
    if (count >= maxPolls && !granted) owed = true;
  };

  const finish = () => {
    active = false;
    clearPending();
  };

  async function fire(token: number): Promise<void> {
    let outcome: PollTick;
    ticking = token;
    try {
      outcome = await tick();
    } catch {
      outcome = 'continue';
    }
    if (ticking === token) ticking = -1;
    if (token !== run) return;
    if (outcome === 'stop') return finish();
    if (outcome === 'skip') {
      // The sixth skip in a row is a used poll: a request that never ends cannot hold the chain for ever.
      skips = (skips + 1) % (MAX_CONSECUTIVE_POLL_SKIPS + 1);
      if (skips === 0) count += 1;
    } else {
      skips = 0;
      if (outcome === 'continue') count += 1;
    }
    if (count >= maxPolls) {
      finish();
      onExhausted();
      return;
    }
    schedule(token);
  }

  return {
    start(key) {
      if (key !== counting) [counting, count, skips, owed, granted] = [key, 0, 0, false, false];
      else countOut();
      run += 1;
      clearPending();
      if (count >= maxPolls && owed) [count, owed, granted] = [maxPolls - 1, false, true];
      if (count >= maxPolls) {
        active = false;
        onExhausted();
        return;
      }
      active = true;
      schedule(run);
    },
    stop() {
      countOut();
      run += 1;
      finish();
    },
    running: () => active,
  };
}
