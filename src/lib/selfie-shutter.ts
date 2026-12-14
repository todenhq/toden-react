// The final capture's shutter (the `capturing` phase of hooks/useLiveness). Pure.
//
// A frame counts toward the shutter only if it could be the selfie, which
// now includes passing the selfie gate itself (lib/selfie-gate.ts). Held for
// CAPTURE_STABLE_FRAMES and the shutter fires; after CAPTURE_WAIT_MS the run's
// best still stands in. The still is always one the gate confirmed
// (lib/selfie-candidates.ts), never the live frame of the moment.
//
// Once fired, the shutter takes nothing more until it is opened again
// (user report 2026-12-12): encoding the still is asynchronous, and frames
// kept arriving in `capturing` meanwhile, so a face leaving the circle could
// fire it a second time and the later selfie won. When the shutter fires with
// no confirmed still to give, the capture goes back to the gate instead of
// photographing whatever is in view. That is not a failed attempt, unless it
// happens MAX_SHUTTER_REFUSALS times in a row.

/**
 * Frames of a steady, well-lit face before the shutter fires (~0.5s at 30fps).
 *
 * Named because it is no longer only a threshold: the capture ring divides by
 * it, so the arc a user watches fill IS this counter. Change it and the ring
 * follows.
 */
export const CAPTURE_STABLE_FRAMES = 15;

/** After this long on the final capture, the run's best front-on frame is used. */
export const CAPTURE_WAIT_MS = 4000;

/** Shutters in a row with no confirmed still before the attempt fails. */
export const MAX_SHUTTER_REFUSALS = 3;

/** One face frame of the final capture. */
export interface ShutterFrame {
  /** The frame passed the selfie gate and could be the selfie. */
  usable: boolean;
  /** The run holds a confirmed still. */
  hasStill: boolean;
  now: number;
}

export class SelfieShutter {
  /** Frames toward the shutter: the capture ring reads it. */
  stable = 0;
  private since = 0;
  private fired = false;
  private refusals = 0;

  /** The final capture starts, or starts again: nothing earned carries over. */
  begin(now: number): void {
    this.stable = 0;
    this.since = now;
    this.fired = false;
  }

  /** A new attempt: the refusals are forgotten too. */
  reset(now: number): void {
    this.begin(now);
    this.refusals = 0;
  }

  /** The shutter has fired and takes nothing more until `begin`. */
  get hasFired(): boolean {
    return this.fired;
  }

  /** One face frame. `shoot` takes the run's confirmed still now. */
  frame(input: ShutterFrame): 'shoot' | 'wait' {
    if (this.fired) return 'wait';
    if (input.hasStill && input.now - this.since > CAPTURE_WAIT_MS) return this.fire();
    if (!input.usable) {
      this.stable = Math.max(0, this.stable - 3);
      return 'wait';
    }
    this.stable += 1;
    return this.stable > CAPTURE_STABLE_FRAMES ? this.fire() : 'wait';
  }

  /**
   * The shutter fired with no confirmed still to give: `again` opens it for
   * the gate to be passed once more; `give_up` after too many in a row.
   */
  refused(now: number): 'again' | 'give_up' {
    this.refusals += 1;
    if (this.refusals >= MAX_SHUTTER_REFUSALS) return 'give_up';
    this.begin(now);
    return 'again';
  }

  /** A selfie was taken: the next refusal starts a fresh count. */
  taken(): void {
    this.refusals = 0;
  }

  private fire(): 'shoot' {
    this.fired = true;
    return 'shoot';
  }
}
