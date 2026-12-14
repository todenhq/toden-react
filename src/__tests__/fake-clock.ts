import type { PollTimers } from '../lib/challenge-poller';

// A virtual clock for timer-driven modules: `set` / `clear` like the
// browser's timers, and `advanceTo(ms)` runs every due callback in time order,
// letting promises settle between them. Nothing here reads the real clock.

export interface FakeClock {
  timers: PollTimers;
  now(): number;
  /** Resolves after `ms` of virtual time. */
  sleep(ms: number): Promise<void>;
  advanceTo(ms: number): Promise<void>;
  pending(): number;
}

export async function settle(rounds = 25): Promise<void> {
  for (let i = 0; i < rounds; i += 1) await Promise.resolve();
}

export function createFakeClock(start = 0): FakeClock {
  let now = start;
  let seq = 0;
  const tasks = new Map<number, { at: number; fn: () => void }>();
  const timers: PollTimers = {
    set(fn, ms) {
      seq += 1;
      tasks.set(seq, { at: now + ms, fn });
      return seq;
    },
    clear(handle) {
      tasks.delete(handle);
    },
  };
  const nextDue = (target: number) =>
    [...tasks.entries()]
      .filter(([, task]) => task.at <= target)
      .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
  return {
    timers,
    now: () => now,
    sleep: (ms) => new Promise<void>((resolve) => timers.set(resolve, ms)),
    async advanceTo(target) {
      for (;;) {
        await settle();
        const due = nextDue(target);
        if (!due) break;
        tasks.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = target;
      await settle();
    },
    pending: () => tasks.size,
  };
}
