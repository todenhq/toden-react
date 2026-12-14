import { describe, it, expect } from 'vitest';
import { verificationReducer, initialVerificationState } from '../context/VerificationContext';
import type { VerificationState } from '../context/types';
import { progressFromState } from './session-progress';
import { businessCheckProgress, restoredBusinessCheck } from './business-check-resume';
import { manualEntryChange } from './business-register-gap';
import { regionChange, REGION_NOT_LISTED } from './business-region';

// A session resumed past the business details step must rebuild how the check
// settled (a register gap, or a company typed in by choice) and the region
// answer, or the details screen asks the wrong fields and Core refuses the
// submission with 422 missing_company_info. Mirrors the RN and Flutter tests.

const EMPTY_CHECK = initialVerificationState.businessCheck;

/** Save, send through the server as JSON, and restore on a fresh flow. */
function resumed(saved: VerificationState) {
  const progress = JSON.parse(JSON.stringify(progressFromState(saved)));
  return {
    progress,
    state: verificationReducer(initialVerificationState, { type: 'RESTORE_PROGRESS', payload: progress, flow: { business: true } }),
  };
}

/** The typed-in path as the step takes it, then a region answer. */
function typedIn(region: string, companyType = ''): VerificationState {
  const { details, check } = manualEntryChange(true, { sandboxOutcome: undefined, isSandbox: true });
  let next = verificationReducer(initialVerificationState, { type: 'SET_BUSINESS_DETAILS', payload: details });
  next = verificationReducer(next, { type: 'SET_BUSINESS_CHECK', payload: check });
  next = verificationReducer(next, { type: 'SET_BUSINESS_DETAILS', payload: { ...regionChange(region), companyType } });
  return { ...next, currentStep: 'business-documents' };
}

const gap = (): VerificationState => ({
  ...initialVerificationState,
  currentStep: 'business-documents',
  businessCheck: {
    ...EMPTY_CHECK,
    status: 'register_gap',
    checkedNumber: 'RC123',
    registerGapRequiredFields: ['registrationName', 'dateOfIncorporation', 'taxId'],
  },
});

describe('the business check across a resumed session', () => {
  it('saves a register gap with its fields and the checked number, never the record', () => {
    expect(resumed(gap()).progress.data.businessCheck).toEqual({
      status: 'register_gap',
      registerGapRequiredFields: ['registrationName', 'dateOfIncorporation', 'taxId'],
      checkedNumber: 'RC123',
    });
  });

  it('saves nothing for a found company: its record and key people stay on the server', () => {
    expect(businessCheckProgress({ ...EMPTY_CHECK, status: 'found', checkedNumber: 'RC1' })).toBeUndefined();
    expect(businessCheckProgress(EMPTY_CHECK)).toBeUndefined();
  });

  it('rebuilds a register gap and its required fields', () => {
    const { businessCheck } = resumed(gap()).state;
    expect(businessCheck.status).toBe('register_gap');
    expect(businessCheck.registerGapRequiredFields).toEqual(['registrationName', 'dateOfIncorporation', 'taxId']);
    expect(businessCheck.checkedNumber).toBe('RC123');
    expect(businessCheck.company).toBeNull();
  });

  it('rebuilds a company typed in by choice with its region not listed and its company type', () => {
    const { state } = resumed(typedIn(REGION_NOT_LISTED, 'Sole proprietorship'));
    expect(state.businessCheck.status).toBe('manual');
    expect(state.business.regionNotListed).toBe(true);
    expect(state.business.subdivisionCode).toBe('');
    expect(state.business.companyType).toBe('Sole proprietorship');
  });

  it('rebuilds the chosen region on the typed-in path', () => {
    const { state } = resumed(typedIn('US-DE'));
    expect(state.businessCheck.status).toBe('manual');
    expect(state.business.subdivisionCode).toBe('US-DE');
    expect(state.business.regionNotListed).toBe(false);
  });

  it('restores an older snapshot without the check as before', () => {
    const state = verificationReducer(initialVerificationState, {
      type: 'RESTORE_PROGRESS',
      payload: { step: 'business-documents', data: { business: { registrationNumber: 'RC9', address: '1 Road' } } },
      flow: { business: true },
    });
    expect(state.businessCheck).toEqual(EMPTY_CHECK);
    expect(state.business.registrationNumber).toBe('RC9');
    expect(state.business.regionNotListed).toBeFalsy();
  });

  it('reads an unreadable saved check as nothing, and a gap with no usable fields as the fallback', () => {
    expect(restoredBusinessCheck('register_gap')).toBeNull();
    expect(restoredBusinessCheck({ status: 'found' })).toBeNull();
    expect(restoredBusinessCheck({ status: 'register_gap', registerGapRequiredFields: ['nope'] })).toEqual({
      status: 'register_gap',
      registerGapRequiredFields: ['registrationName', 'address', 'dateOfIncorporation', 'companyType'],
      checkedNumber: null,
    });
  });
});
