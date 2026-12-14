import type { ChallengePoller } from './challenge-poller';
import { pollBudgetKey } from './contact-engine-state';
import { wantsPoll } from './contact-engine-store';
import type { EngineState } from './contact-engine-types';

// ─── The status poll across the step leaving and coming back ─────────────────
//
// A hidden or remounted step leaves (`detach`) and may come back (`attach`).
// The leave stops the poll; a status call still out then is counted as a used
// poll by the poller, and its answer is dropped even if the step is back before
// it lands, because the leave count changed while it was out (round 8, QA7-01,
// QA7-03). The return restarts the poll under the current state's budget key
// only when it was running at the first leave and the state still wants polling
// (QA7-02), so the cap per code stands: at most the cap, plus one call after a
// return whose leave dropped the key's last budgeted call (round 9, QA8-01).
// A second leave before the return keeps the first one's flag (QA7-05). The key is the leave's own unless a send
// answer landed while detached (reduced, starting nothing), which brings its
// own. Tests: `contact-engine-driver-leaves.test.ts`.

export interface EngineLeaves {
  /** How many times the step has left; a status call compares it before and after. */
  count(): number;
  leave(): void;
  back(state: EngineState): void;
}

export function createEngineLeaves(poller: ChallengePoller): EngineLeaves {
  let leaves = 0;
  let restart = false;
  return {
    count: () => leaves,
    leave() {
      leaves += 1;
      restart = restart || poller.running();
      poller.stop();
    },
    back(state) {
      if (restart && wantsPoll(state)) poller.start(pollBudgetKey(state));
      restart = false;
    },
  };
}
