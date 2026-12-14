import { browserTimers, type PollTimers } from './challenge-poller';
import { RETRY_BEHIND_CHECK_MAX_MS } from './resend-retry';

// ─── The contact step's own requests, one at a time ─────────────────────────
//
// A send or a check of the step is counted while it runs: a counter, so one
// request finishing never clears the busy flag of another still out. A send the
// person taps is refused while anything of the step is under way, or while a
// resend is in flight or waiting on its automatic retry. Without that, the
// "Send by {channel} instead" link could open a new paid challenge next to a
// resend on the old one, and two codes would go out a second apart (review
// M5-SEC-01). A check is held back only by a send or another check: a code
// typed while a resend is out is checked at once (round 3, decision 3).
// The engine's own fallback and fresh sends are never refused: one that comes
// while a check is out waits for it and runs once after it, unless by then it
// is no longer wanted (the check verified, the session ended, the step went
// away or the challenge changed). It waits 15 s at most, like the resend's
// retry: a check that hangs must not hold a paid send the person asked for
// long ago (round 4, decision 3, M5-SEC-14). It is then dropped, and the
// screen already offers the way on the answer left ("Send a new code" after a
// 410, the 4.5.0 Resend link after a 404) for the person to tap.

export interface StepRequests {
  /** A send or check of the step is in flight. */
  busy(): boolean;
  /** Runs a send the person tapped unless anything is under way; false when it was refused. */
  send(run: () => Promise<void>): Promise<boolean>;
  /** Runs a check unless a send or check is under way; false when it was refused. */
  check(run: () => Promise<void>): Promise<boolean>;
  /** Runs the engine's own send once nothing is in flight; false when it was no longer wanted, or waited 15 s. */
  engineSend(run: () => Promise<void>, stillWanted: () => boolean): Promise<boolean>;
}

export function createStepRequests(opts: {
  /** A resend is in flight or waiting on its automatic retry. */
  engineBusy: () => boolean;
  onBusyChange?: (busy: boolean) => void;
  timers?: PollTimers;
  now?: () => number;
}): StepRequests {
  const timers = opts.timers ?? browserTimers;
  const now = opts.now ?? Date.now;
  let count = 0;
  let idleWaiters: Array<() => void> = [];

  async function track(run: () => Promise<void>): Promise<boolean> {
    count += 1;
    if (count === 1) opts.onBusyChange?.(true);
    try {
      await run();
    } finally {
      count -= 1;
      if (count === 0) {
        opts.onBusyChange?.(false);
        const waiters = idleWaiters;
        idleWaiters = [];
        waiters.forEach((wake) => wake());
      }
    }
    return true;
  }

  /** True once nothing is in flight, false when `deadlineMs` came first (the waiter is then gone). */
  function idleBy(deadlineMs: number): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const wake = () => {
        timers.clear(handle);
        resolve(true);
      };
      const handle = timers.set(() => {
        idleWaiters = idleWaiters.filter((waiter) => waiter !== wake);
        resolve(false);
      }, Math.max(0, deadlineMs - now()));
      idleWaiters.push(wake);
    });
  }

  async function engineSend(run: () => Promise<void>, stillWanted: () => boolean): Promise<boolean> {
    const deadlineMs = now() + RETRY_BEHIND_CHECK_MAX_MS;
    while (count > 0) {
      if (!(await idleBy(deadlineMs))) return false;
    }
    return stillWanted() ? track(run) : false;
  }

  return {
    busy: () => count > 0,
    send: (run) => (count > 0 || opts.engineBusy() ? Promise.resolve(false) : track(run)),
    check: (run) => (count > 0 ? Promise.resolve(false) : track(run)),
    engineSend,
  };
}
