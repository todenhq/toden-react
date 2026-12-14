import { codeIsUsedUp } from '../lib/contact-errors';
import { isStaleCheck } from '../lib/contact-engine-state';
import type { EngineState } from '../lib/contact-engine-types';

// ─── What a failed check means for the step ─────────────────────────────────
//
// A check can run while a resend is out (round 3, decision 3), so the resent
// code may land before the check answers. Core resets the attempts when it
// promotes that code, so a "used up" answer about the older code must not lock
// the new one: the step says the old code is no longer valid and keeps the
// field open (round 4, decision 1: M5-QA3-01, M5-SEC-13). The mode is read
// when the answer lands, from the engine's live state: a resend 404 during the
// check has already put the step back on 4.5.0's rules (M5-QA3-05).

export type CheckFailureAction =
  /** Used up, but about an older code: no lock, the "no longer valid" alert, an empty open field. */
  | 'staleUsedUp'
  /** Used up for the code on screen, in engine mode: the engine locks the field. */
  | 'engineUsedUp'
  /** Everything else, including legacy mode's own used-up lock: today's handling. */
  | 'other';

/** `live` is the engine state when the answer landed; `checkedEpoch` its code epoch when the check started. */
export function checkFailureAction(err: unknown, live: EngineState, checkedEpoch: number): CheckFailureAction {
  if (!codeIsUsedUp(err) || live.mode !== 'engine' || live.challengeId === null) return 'other';
  return isStaleCheck(live, checkedEpoch) ? 'staleUsedUp' : 'engineUsedUp';
}
