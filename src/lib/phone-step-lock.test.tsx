import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  handBackFor,
  leavesLockBackwards,
  phoneHandsBack,
  phoneOpeningRestore,
  phoneOpeningStep,
  phoneStepLockFor,
  type PhoneCaptureStep,
} from './phone-capture';
import { progressFromState } from './session-progress';
import {
  VerificationProvider,
  initialVerificationState,
  useVerificationContext,
  verificationReducer,
} from '../context/VerificationContext';
import type { VerificationAction, VerificationState } from '../context/types';

// User report 2026-12-12: on the computer, the selfie done, the tester chose
// "Use your phone instead" on the supporting documents step and scanned the
// code. The phone opened on the SELFIE. The phone restored the computer's
// progress, and a selfie restored without its recording is dropped and sends
// a flow saved after liveness back to it (lib/liveness-resume.ts). The rule
// now: the phone is locked to the step it was scanned for.

const countries = { countries: [{ country: 'NG' }] };

/** The computer's saved progress: the ID and the selfie done, the flow on `step`. */
const computerProgress = (step: string) => ({
  step,
  mediaIds: { documentFront: 'med_front', selfie: 'med_selfie', livenessVideo: 'med_video' },
  data: { selectedCountry: 'NG', selectedIdType: 'passport' },
});

/** The order of a flow that asks for all three document steps after the selfie. */
const ORDER = [
  'consent',
  'country-select',
  'id-type',
  'document-capture',
  'liveness',
  'supporting-documents',
  'proof-of-address',
  'submitted',
];
const BUSINESS_ORDER = [
  'consent',
  'business-details',
  'business-key-people',
  'business-documents',
  'applicant-role',
  'document-capture',
  'liveness',
  'submitted',
];

/** The phone's state as its provider seeds it, before the first paint. */
function phoneOpens(step: PhoneCaptureStep, order = ORDER): VerificationState {
  const handBack = handBackFor(step);
  const restore = phoneOpeningRestore(handBack, computerProgress(step), countries, { business: false });
  expect(restore).not.toBeNull();
  const opened = verificationReducer(initialVerificationState, restore!);
  return verificationReducer(opened, { type: 'SET_PHONE_STEP_LOCK', payload: phoneStepLockFor(handBack, order) });
}

const RETURNING: Array<[PhoneCaptureStep, string[]]> = [
  ['supporting-documents', ORDER],
  ['proof-of-address', ORDER],
  ['business-documents', BUSINESS_ORDER],
];

describe('a phone scanned for a document step opens on exactly that step', () => {
  it('reproduces the report: the plain restore sent supporting documents back to the selfie', () => {
    const plain = verificationReducer(initialVerificationState, {
      type: 'RESTORE_PROGRESS',
      payload: computerProgress('supporting-documents'),
    });
    expect(plain.currentStep).toBe('liveness');
  });

  it.each(RETURNING)('opens on %s, never the selfie, with the selfie done on the computer', (step, order) => {
    const phone = phoneOpens(step, order);
    expect(phone.currentStep).toBe(step);
    expect(phone.currentStep).not.toBe('liveness');
    // The computer holds the selfie and its recording, and submits them.
    expect(phone.mediaIds.selfie).toBeUndefined();
    expect(phone.mediaIds.documentFront).toBe('med_front');
  });

  it.each(RETURNING)('opens on %s even with no saved progress at all', (step) => {
    const restore = phoneOpeningRestore(handBackFor(step), undefined, countries, undefined);
    expect(verificationReducer(initialVerificationState, restore!).currentStep).toBe(step);
  });

  it('opens on its step even when the saved country is no longer offered', () => {
    const restore = phoneOpeningRestore(
      handBackFor('supporting-documents'),
      computerProgress('supporting-documents'),
      { countries: [{ country: 'GH' }] },
      undefined,
    );
    expect(restore!.payload).toEqual({});
    expect(verificationReducer(initialVerificationState, restore!).currentStep).toBe('supporting-documents');
  });

  it('paints the step on the first render: the provider restores before mounting its children', () => {
    const restore = phoneOpeningRestore(
      handBackFor('supporting-documents'),
      computerProgress('supporting-documents'),
      countries,
      undefined,
    )!;
    function Probe() {
      const { state } = useVerificationContext();
      return <span>{state.currentStep}</span>;
    }
    const html = renderToStaticMarkup(
      <VerificationProvider initialRestore={restore}>
        <Probe />
      </VerificationProvider>,
    );
    expect(html).toBe('<span>supporting-documents</span>');
  });

  it('leaves the liveness phone as it was: it finishes the flow, with no lock', () => {
    expect(phoneOpeningStep(handBackFor('liveness'))).toBeNull();
    expect(phoneOpeningRestore(handBackFor('liveness'), computerProgress('liveness'), countries, undefined)).toBeNull();
    expect(phoneStepLockFor(handBackFor('liveness'), ORDER)).toBeNull();
  });
});

describe('the phone never leaves its step for an earlier one', () => {
  const earlier = (order: string[], step: string) => order.slice(0, order.indexOf(step));

  it.each(RETURNING)('refuses every move from %s to an earlier step, and gives the flow back', (step, order) => {
    for (const target of earlier(order, step)) {
      const phone = phoneOpens(step, order);
      const moved = verificationReducer(phone, { type: 'SET_STEP', payload: target as VerificationState['currentStep'] });
      expect(moved.currentStep).toBe(step);
      expect(moved.phoneStepLock?.backedOut).toBe(true);
      // The hand-back leaves the computer on the same step.
      expect(progressFromState(moved).step).toBe(step);
    }
  });

  it('refuses a step the flow does not hold', () => {
    const phone = phoneOpens('supporting-documents');
    const moved = verificationReducer(phone, { type: 'SET_STEP', payload: 'questionnaire' });
    expect(moved.currentStep).toBe('supporting-documents');
    expect(moved.phoneStepLock?.backedOut).toBe(true);
  });

  it('refuses the multi-ID step back into the last ID too', () => {
    const phone = { ...phoneOpens('supporting-documents'), multiIdSlots: [{ idType: 'passport' }] } as VerificationState;
    const action: VerificationAction = { type: 'UNCOMMIT_MULTI_ID_SLOT', payload: { step: 'document-capture' } };
    expect(verificationReducer(phone, action).currentStep).toBe('supporting-documents');
  });

  it('keeps moves inside the step and other actions as they were', () => {
    const phone = phoneOpens('supporting-documents');
    const next = verificationReducer(phone, {
      type: 'SET_SUPPORTING_DOCUMENTS',
      payload: [{ type: 'bank_statement', mediaId: 'med_doc' }],
    } as VerificationAction);
    expect(next.currentStep).toBe('supporting-documents');
    expect(next.phoneStepLock?.backedOut).toBeFalsy();
  });

  it('does not touch a flow without a lock', () => {
    expect(leavesLockBackwards(null, 'supporting-documents', 'liveness')).toBe(false);
    const computer = { ...initialVerificationState, currentStep: 'supporting-documents' } as VerificationState;
    expect(verificationReducer(computer, { type: 'SET_STEP', payload: 'liveness' }).currentStep).toBe('liveness');
  });
});

describe('the phone gives the flow back as soon as its step is done', () => {
  it('hands back on Continue from supporting documents, before proof of address is shown', () => {
    const handBack = handBackFor('supporting-documents');
    const phone = phoneOpens('supporting-documents');
    expect(phoneHandsBack(handBack, phone.currentStep, true)).toBe(false);
    const moved = verificationReducer(phone, { type: 'SET_STEP', payload: 'proof-of-address' });
    expect(moved.currentStep).toBe('proof-of-address');
    expect(phoneHandsBack(handBack, moved.currentStep, true)).toBe(true);
    expect(progressFromState(moved).step).toBe('proof-of-address');
  });

  it('hands back on Continue from the last step before the end, so the computer submits', () => {
    const handBack = handBackFor('proof-of-address');
    const moved = verificationReducer(phoneOpens('proof-of-address'), { type: 'SUBMIT_VERIFICATION' });
    expect(moved.currentStep).toBe('submitted');
    expect(phoneHandsBack(handBack, moved.currentStep, true)).toBe(true);
  });

  it('hands back on Continue from the company documents, before the applicant steps', () => {
    const handBack = handBackFor('business-documents');
    const moved = verificationReducer(phoneOpens('business-documents', BUSINESS_ORDER), {
      type: 'SET_STEP',
      payload: 'applicant-role',
    });
    expect(moved.currentStep).toBe('applicant-role');
    expect(phoneHandsBack(handBack, moved.currentStep, true)).toBe(true);
  });
});
