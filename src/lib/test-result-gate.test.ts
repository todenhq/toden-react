import { describe, expect, it } from 'vitest';
import type { VerificationAction } from '../context/types';
import { initialVerificationState, verificationReducer } from '../context/VerificationContext';
import { createTestResultGate, leavesOpeningStep, testResultAskDue, testResultChangeRequest } from './test-result-gate';
import { progressFromState } from './session-progress';
import { testResultControlShown, testResultPickMade, testResultTone } from './test-result';

const SANDBOX = { environment: 'SANDBOX', testResultPicker: true };
const DEVELOPMENT = { environment: 'DEVELOPMENT', testResultPicker: true };

/** The gate over a real reducer, as the opening step's dispatch sees it. */
function flow(served: { environment?: string; testResultPicker?: boolean }, start = initialVerificationState) {
  let state = start;
  let asks = 0;
  const dispatch = (action: VerificationAction) => {
    state = verificationReducer(state, action);
  };
  const gate = createTestResultGate({
    dispatch,
    state: () => state,
    due: () => testResultAskDue(served, false, state),
    ask: () => {
      asks += 1;
    },
  });
  return { gate, get state() { return state; }, get asks() { return asks; } };
}

const CONTINUE: VerificationAction = { type: 'SET_STEP', payload: 'id-type' };

describe('Continue on the opening step', () => {
  it('opens the sheet when the picker is offered and nothing was picked', () => {
    const f = flow(DEVELOPMENT);
    f.gate.dispatch(CONTINUE);
    expect(f.asks).toBe(1);
    expect(f.state.currentStep).toBe('consent');
  });

  it('moves on directly once a pick exists', () => {
    const f = flow(DEVELOPMENT, verificationReducer(initialVerificationState, { type: 'SET_TEST_OUTCOME', payload: null }));
    f.gate.dispatch(CONTINUE);
    expect(f.asks).toBe(0);
    expect(f.state.currentStep).toBe('id-type');
  });

  it('moves on directly when the picker is not offered', () => {
    for (const served of [{ environment: 'SANDBOX' }, { environment: 'PRODUCTION', testResultPicker: true }]) {
      const f = flow(served);
      f.gate.dispatch(CONTINUE);
      expect(f.asks).toBe(0);
      expect(f.state.currentStep).toBe('id-type');
    }
    expect(testResultAskDue(DEVELOPMENT, true, initialVerificationState)).toBe(false);
  });

  it('stays on the step, with no pick, when the sheet is closed; Continue asks again', () => {
    const f = flow(DEVELOPMENT);
    f.gate.dispatch(CONTINUE);
    f.gate.dismiss();
    expect(f.state.currentStep).toBe('consent');
    expect(f.state.testOutcomeChosen).toBe(false);
    f.gate.dispatch(CONTINUE);
    expect(f.asks).toBe(2);
  });

  it("saves the pick and moves on with the sheet's Continue", () => {
    const f = flow(SANDBOX);
    f.gate.dispatch(CONTINUE);
    f.gate.confirm('declined');
    expect(f.state.testOutcome).toBe('declined');
    expect(f.state.testOutcomeChosen).toBe(true);
    expect(f.state.currentStep).toBe('id-type');
  });

  it('passes everything that does not leave the step', () => {
    const f = flow(DEVELOPMENT);
    f.gate.dispatch({ type: 'SET_USER_DATA', payload: { firstName: 'Ada' } } as VerificationAction);
    f.gate.dispatch({ type: 'SET_STEP', payload: 'consent' });
    expect(f.asks).toBe(0);
    expect(leavesOpeningStep({ currentStep: 'id-type' }, { type: 'SET_STEP', payload: 'consent', back: true })).toBe(false);
    expect(leavesOpeningStep({ currentStep: 'consent' }, { type: 'SUBMIT_VERIFICATION' })).toBe(true);
  });
});

describe('a resumed session', () => {
  it('with a saved pick is not asked again, Real result included in Development', () => {
    const picked = verificationReducer(initialVerificationState, { type: 'SET_TEST_OUTCOME', payload: null });
    const saved = progressFromState(picked);
    expect(saved.data?.testOutcomeChosen).toBe(true);
    const resumed = verificationReducer(initialVerificationState, { type: 'RESTORE_PROGRESS', payload: saved as never });
    expect(testResultAskDue(DEVELOPMENT, false, resumed)).toBe(false);
  });

  it('with a saved Real result in Sandbox counts as no pick', () => {
    expect(testResultPickMade('SANDBOX', true, null)).toBe(false);
    expect(testResultPickMade('SANDBOX', true, 'approved')).toBe(true);
    expect(testResultPickMade('DEVELOPMENT', true, null)).toBe(true);
    const resumed = verificationReducer(initialVerificationState, {
      type: 'RESTORE_PROGRESS',
      payload: { data: { testOutcomeChosen: true } } as never,
    });
    expect(testResultAskDue(SANDBOX, false, resumed)).toBe(true);
  });
});

describe("the header control's change mode", () => {
  const OFFERED = { environment: 'SANDBOX', testResultPicker: true };
  const shown = (over: Partial<Parameters<typeof testResultControlShown>[0]>) =>
    testResultControlShown({ served: OFFERED, previewMode: false, chosen: true, pick: 'review', submitted: false, ...over });

  it('shows only when offered, picked and not submitted', () => {
    expect(shown({})).toBe(true);
    expect(shown({ served: { environment: 'SANDBOX' } })).toBe(false);
    expect(shown({ served: { environment: 'PRODUCTION', testResultPicker: true } })).toBe(false);
    expect(shown({ previewMode: true })).toBe(false);
    expect(shown({ chosen: false, pick: null })).toBe(false);
    expect(shown({ pick: null })).toBe(false); // Real result is no pick in Sandbox
    expect(shown({ served: { environment: 'DEVELOPMENT', testResultPicker: true }, pick: null })).toBe(true);
    expect(shown({ submitted: true })).toBe(false);
  });

  it('maps each pick to its tint', () => {
    expect(testResultTone('approved')).toBe('success');
    expect(testResultTone('review')).toBe('warning');
    expect(testResultTone('declined')).toBe('error');
    expect(testResultTone(null)).toBe('neutral');
  });

  it('opens on the current pick, saves the new one and leaves the step', () => {
    let state = { ...initialVerificationState, currentStep: 'liveness' as const, testOutcome: 'review' as const, testOutcomeChosen: true };
    const request = testResultChangeRequest(state.testOutcome, (action) => {
      state = verificationReducer(state, action) as typeof state;
    });
    expect(request.current).toBe('review');
    request.onContinue('approved');
    expect(state.testOutcome).toBe('approved');
    expect(state.testOutcomeChosen).toBe(true);
    expect(state.currentStep).toBe('liveness');
    expect(progressFromState(state).data?.testOutcome).toBe('approved');
  });

  it('changes nothing when closed', () => {
    const actions: VerificationAction[] = [];
    const request = testResultChangeRequest('declined', (action) => actions.push(action));
    request.onClose?.();
    expect(request.onClose).toBeUndefined();
    expect(actions).toEqual([]);
  });
});
