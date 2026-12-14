// The tester's Test result sheet (2026-12-12): Continue on the flow's opening
// step opens it, instead of moving on, while the picker is offered
// (lib/test-result.ts) and the tester has not answered it this session. Its
// Continue saves the pick and then makes the move Continue was making; closing
// it makes no pick and leaves the tester on the step.
//
// Every opening step moves on through `dispatch`, so the move is held there
// rather than in each step's own Continue (components/TestResultGate.tsx).

import type { VerificationAction, VerificationState } from '../context/types';
import { testResultPickMade, testResultPickerShown, type TestOutcome } from './test-result';

/** PURE. Whether an action dispatched on the opening step moves the flow on from it. */
export function leavesOpeningStep(state: Pick<VerificationState, 'currentStep'>, action: VerificationAction): boolean {
  switch (action.type) {
    case 'SET_STEP':
      return action.back !== true && action.payload !== state.currentStep;
    case 'SUBMIT_VERIFICATION':
    case 'COMMIT_MULTI_ID_SLOT':
      return true;
    default:
      return false;
  }
}

/** PURE. Whether Continue on the opening step asks for the test result first. */
export function testResultAskDue(
  served: { environment?: string | null; testResultPicker?: boolean },
  previewMode: boolean,
  picked: Pick<VerificationState, 'testOutcomeChosen' | 'testOutcome'>,
): boolean {
  if (previewMode || !testResultPickerShown(served)) return false;
  return !testResultPickMade(served.environment, picked.testOutcomeChosen, picked.testOutcome);
}

export interface TestResultGate {
  /** The opening step's dispatch: a move on is held while the sheet is due. */
  dispatch: (action: VerificationAction) => void;
  /** The sheet's Continue: the pick, then the held move. */
  confirm: (pick: TestOutcome | null) => void;
  /** The sheet closed without Continue: no pick, no move. */
  dismiss: () => void;
}

/**
 * The gate between the opening step and the flow. `due` and `state` are read
 * at each dispatch, so the gate is built once per mount.
 */
export function createTestResultGate(deps: {
  dispatch: (action: VerificationAction) => void;
  state: () => Pick<VerificationState, 'currentStep'>;
  due: () => boolean;
  ask: () => void;
}): TestResultGate {
  let held: VerificationAction | null = null;
  return {
    dispatch(action) {
      if (deps.due() && leavesOpeningStep(deps.state(), action)) {
        held = action;
        deps.ask();
        return;
      }
      deps.dispatch(action);
    },
    confirm(pick) {
      const move = held;
      held = null;
      deps.dispatch({ type: 'SET_TEST_OUTCOME', payload: pick });
      if (move) deps.dispatch(move);
    },
    dismiss() {
      held = null;
    },
  };
}

/** One opening of the flow's Test result sheet (components/TestResultSheetHost.tsx). */
export interface TestResultSheetRequest {
  /** The pick selected when it opens; left out, the environment's first. */
  current?: TestOutcome | null;
  onContinue: (pick: TestOutcome | null) => void;
  /** Closed without Continue. */
  onClose?: () => void;
}

/**
 * The header control's request: change mode. The current pick is selected;
 * Continue saves the new one (SET_TEST_OUTCOME, which marks it chosen and
 * saves it with the progress) and the flow stays on its step. Closing it
 * changes nothing, so there is no onClose.
 */
export function testResultChangeRequest(
  current: TestOutcome | null,
  dispatch: (action: VerificationAction) => void,
): TestResultSheetRequest {
  return { current, onContinue: (pick) => dispatch({ type: 'SET_TEST_OUTCOME', payload: pick }) };
}
