import { describe, it, expect } from 'vitest';
import { verificationReducer, initialVerificationState } from '../context/VerificationContext';
import type { VerificationState } from '../context/types';
import { progressFromState } from './session-progress';
import { bankAccountSubmission, type BankAccountEntry, type WorkflowBankAccountConfig } from './bank-account';
import { bankAccountResumeStep, restoredBankAccount } from './bank-account-resume';

// A run whose workflow asks for a bank account was closed after the step and
// continued from a later one: the entry was never saved with progress, so the
// submission carried no bank account and the verification had no bank result
// (2026-12-01). It now rides progress and comes back on resume.

const BLOCK: WorkflowBankAccountConfig = { enabled: true, countries: ['NG', 'ZA'] };

const ENTRY: BankAccountEntry = {
  country: 'ZA',
  bankCode: '470010',
  bankName: 'Capitec Bank',
  values: { accountNumber: '1234 5678 90', accountType: 'savings', idNumber: '9001015009087' },
};

/** Save, send through the server as JSON, and restore on a fresh flow. */
function resumed(saved: VerificationState, flow: { bankAccount?: WorkflowBankAccountConfig; business?: boolean }) {
  const progress = JSON.parse(JSON.stringify(progressFromState(saved)));
  return verificationReducer(initialVerificationState, { type: 'RESTORE_PROGRESS', payload: progress, flow });
}

function atStep(step: VerificationState['currentStep'], bankAccount: BankAccountEntry | null): VerificationState {
  return { ...initialVerificationState, currentStep: step, bankAccount };
}

describe('the bank account across a resumed session', () => {
  it('is saved with progress with exactly what the submission needs', () => {
    expect(progressFromState(atStep('questionnaire', ENTRY)).data?.bankAccount).toEqual({
      country: 'ZA',
      bankCode: '470010',
      bankName: 'Capitec Bank',
      values: { accountNumber: '1234 5678 90', accountType: 'savings', idNumber: '9001015009087' },
    });
    expect(progressFromState(atStep('questionnaire', null)).data?.bankAccount).toBeUndefined();
  });

  it('comes back on resume, and the submission carries it', () => {
    const state = resumed(atStep('questionnaire', ENTRY), { bankAccount: BLOCK });
    expect(state.bankAccount).toEqual(ENTRY);
    expect(state.currentStep).toBe('questionnaire');
    expect(bankAccountSubmission(BLOCK, state.bankAccount)).toEqual({
      bankAccount: {
        country: 'ZA',
        bankCode: '470010',
        accountNumber: '1234567890',
        accountType: 'savings',
        idNumber: '9001015009087',
      },
    });
  });

  it('restores nothing from a malformed or old snapshot, and never throws', () => {
    const progress = (bankAccount: unknown) => ({ step: 'id-type', data: { bankAccount } });
    for (const bad of [
      'NG-0123456789',
      42,
      [],
      { country: 'NG' },
      { country: 'NG', bankCode: '', bankName: 'X', values: { accountNumber: '0123456789' } },
      { country: 'NG', bankCode: '058', bankName: 'GTBank', values: { accountNumber: 123 } },
      { country: 'NG', bankCode: '058', bankName: 'GTBank', values: { accountNumber: 'abc' } },
      { country: 'NG', bankCode: '058', bankName: 'GTBank', values: {} },
      { country: 'NG', bankCode: '058', bankName: 'GTBank', values: { accountNumber: '0123456789', idNumber: '' } },
      { country: 'XX', bankCode: '058', bankName: 'GTBank', values: { accountNumber: '0123456789' } },
    ]) {
      const state = verificationReducer(initialVerificationState, {
        type: 'RESTORE_PROGRESS',
        payload: progress(bad),
        flow: { bankAccount: BLOCK },
      });
      expect(state.bankAccount).toBeNull();
      expect(state.currentStep).toBe('id-type');
    }
  });

  it('is dropped when the step no longer offers its country, or is off', () => {
    expect(resumed(atStep('id-type', ENTRY), { bankAccount: { enabled: true, countries: ['NG', 'KE'] } }).bankAccount).toBeNull();
    expect(resumed(atStep('id-type', ENTRY), { bankAccount: { enabled: false } }).bankAccount).toBeNull();
    expect(resumed(atStep('id-type', ENTRY), {}).bankAccount).toBeNull();
  });

  it('sends a person past the step back to it when the saved entry cannot be restored, so the step asks again', () => {
    const narrowed: WorkflowBankAccountConfig = { enabled: true, countries: ['NG'] };
    expect(resumed(atStep('questionnaire', ENTRY), { bankAccount: narrowed }).currentStep).toBe('bank-account');
    expect(resumed(atStep('submitted', ENTRY), { bankAccount: narrowed }).currentStep).toBe('bank-account');
    // A business's flow reaches its key people and applicant capture after the step.
    expect(resumed(atStep('business-key-people', ENTRY), { bankAccount: narrowed, business: true }).currentStep).toBe('bank-account');
    // Before the step there is nothing to redo: it asks when they get there.
    expect(resumed(atStep('id-type', ENTRY), { bankAccount: narrowed }).currentStep).toBe('id-type');
    // The step is off now: nothing to ask.
    expect(resumed(atStep('questionnaire', ENTRY), { bankAccount: { enabled: false } }).currentStep).toBe('questionnaire');
  });

  it('leaves a skipped optional step skipped: nothing was saved, so nothing is asked again', () => {
    const optional: WorkflowBankAccountConfig = { enabled: true, required: false };
    const state = resumed(atStep('questionnaire', null), { bankAccount: optional });
    expect(state.bankAccount).toBeNull();
    expect(state.currentStep).toBe('questionnaire');
  });

  it('checks the restored values as the step does', () => {
    const ng = { country: 'NG', bankCode: '058', bankName: 'GTBank', values: { accountNumber: '0123-456 789' } };
    expect(restoredBankAccount(ng, BLOCK)).toEqual(ng);
    expect(restoredBankAccount({ ...ng, values: { accountNumber: '0123456789', note: 'x' } }, BLOCK)).toEqual({
      ...ng,
      values: { accountNumber: '0123456789' },
    });
    expect(restoredBankAccount({ ...ng, values: { accountNumber: '0123456789', accountType: '  ' } }, BLOCK)).toBeNull();
    expect(bankAccountResumeStep(undefined, { saved: ng, restored: null, block: BLOCK, business: false })).toBeUndefined();
  });
});
