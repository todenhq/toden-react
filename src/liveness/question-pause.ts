import type { LivenessState } from './types';

// ---------------------------------------------------------------------------
// The liveness check while "Leave verification?" is up (components/LeaveConfirm).
//
// The question opens over the liveness camera (the header X, the camera's X,
// Escape and the overlay all ask it). While it is up nothing timed runs: the
// challenge's deadline is stopped (below), frames are not judged (no gesture
// passes, no face is lost, the ready pause and the ring do not move), the
// next challenge after one that just passed waits, a running flash sequence
// is cut, the shutter's wait holds and the voice stops.
//
// Keep going restarts the CURRENT challenge with a fresh, full clock and
// cleared gesture windows, as a second face leaving already does, rather than
// resuming mid-gesture: the windows would join frames from before the
// question to frames after it, across a gap spent reading it. A cut flash
// runs again from the start, not as its retry. Leave keeps everything
// stopped, so it records no failed attempt.
//
// The same rules as the React Native SDK's liveness/questionPause.ts and the
// Flutter SDK's LivenessNotifier.
// ---------------------------------------------------------------------------

type Timers = {
  setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (id: ReturnType<typeof setTimeout>) => void;
};

/**
 * A challenge's deadline that the question stops. A start while it is
 * stopped does nothing: Keep going starts the challenge's clock again in full.
 */
export class ChallengeDeadline {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;

  constructor(
    private readonly timers: Timers = {
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (id) => clearTimeout(id),
    },
  ) {}

  /** `timeout` after `ms`, unless cleared or stopped first. */
  start(ms: number, timeout: () => void): void {
    this.clear();
    if (this.stopped) return;
    this.timer = this.timers.setTimeout(() => {
      this.timer = null;
      timeout();
    }, ms);
  }

  clear(): void {
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = null;
  }

  /** The question is up: the clock stops, and no start runs one. */
  pause(): void {
    this.stopped = true;
    this.clear();
  }

  /** It was answered with Keep going: the challenge starts its clock again. */
  resume(): void {
    this.stopped = false;
  }

  get running(): boolean {
    return this.timer !== null;
  }
}

/** What Keep going does for the step on show. */
export type QuestionResume = 'restart-challenge' | 'next-challenge' | 'restart-capture' | 'restart-ready' | 'nothing';

/**
 * PURE. What Keep going does: never a failure. `nextHeld` is a challenge
 * that passed just before the question, whose successor waited.
 */
export function questionResume({
  phase,
  nextHeld,
}: {
  phase: LivenessState['phase'];
  nextHeld: boolean;
}): QuestionResume {
  switch (phase) {
    case 'positioning':
      return 'restart-ready';
    case 'challenge':
      return 'restart-challenge';
    case 'challenge_passed':
      return nextHeld ? 'next-challenge' : 'nothing';
    case 'capturing':
      return 'restart-capture';
    default:
      return 'nothing';
  }
}
