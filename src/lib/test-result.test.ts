import { describe, expect, it } from 'vitest';
import { isTestOutcome, restoredTestOutcome, servedTestResultPicker, testOutcomeField, testResultPickerShown } from './test-result';
import { progressFromState, isUntouchedProgress } from './session-progress';
import { initialVerificationState, verificationReducer } from '../context/VerificationContext';

describe('the tester result pick', () => {
  it('is offered only when Core serves it on, in Sandbox or Development', () => {
    expect(testResultPickerShown({ environment: 'SANDBOX', testResultPicker: true })).toBe(true);
    expect(testResultPickerShown({ environment: 'DEVELOPMENT', testResultPicker: true })).toBe(true);
    expect(testResultPickerShown({ environment: 'PRODUCTION', testResultPicker: true })).toBe(false);
    expect(testResultPickerShown({ environment: 'SANDBOX' })).toBe(false);
    expect(testResultPickerShown({ environment: undefined, testResultPicker: true })).toBe(false);
  });

  it('reads the switch as on when any served source says true, and absent otherwise', () => {
    expect(servedTestResultPicker(undefined, true)).toBe(true);
    expect(servedTestResultPicker(undefined, false, 'true')).toBeUndefined();
  });

  it('knows the three results and nothing else', () => {
    for (const value of ['approved', 'review', 'declined']) expect(isTestOutcome(value)).toBe(true);
    for (const value of ['real', 'APPROVED', '', null, 1]) expect(isTestOutcome(value)).toBe(false);
  });

  it('sends testOutcome only while the card is offered and a result is picked', () => {
    const on = { environment: 'SANDBOX', testResultPicker: true };
    expect(testOutcomeField(on, 'declined')).toEqual({ testOutcome: 'declined' });
    expect(testOutcomeField(on, null)).toEqual({});
    expect('testOutcome' in testOutcomeField(on, null)).toBe(false);
    expect(testOutcomeField({ environment: 'PRODUCTION', testResultPicker: true }, 'approved')).toEqual({});
    expect(testOutcomeField({ environment: 'SANDBOX' }, 'approved')).toEqual({});
  });

  it('is saved with the progress and restored on resume', () => {
    const picked = verificationReducer(initialVerificationState, { type: 'SET_TEST_OUTCOME', payload: 'review' });
    const saved = progressFromState(picked);
    expect(saved.data?.testOutcome).toBe('review');
    // A pick alone is worth saving, so a reload brings it back.
    expect(isUntouchedProgress(saved, picked.currentStep)).toBe(false);
    const resumed = verificationReducer(initialVerificationState, { type: 'RESTORE_PROGRESS', payload: saved as never });
    expect(resumed.testOutcome).toBe('review');
  });

  it('restores an unknown saved value as Real result', () => {
    expect(restoredTestOutcome('maybe')).toBeNull();
    const resumed = verificationReducer(initialVerificationState, { type: 'RESTORE_PROGRESS', payload: { data: { testOutcome: 'maybe' } } });
    expect(resumed.testOutcome).toBeNull();
  });
});
