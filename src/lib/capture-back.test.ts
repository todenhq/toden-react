import { describe, expect, it } from 'vitest';
import { initialVerificationState, verificationReducer } from '../context/VerificationContext';
import type { VerificationState } from '../context/types';
import { backFromCheckAction, backToStepAction, goBackAfterRefusalAction } from './capture-back';
import { captureLegBackStep, livenessRunsFor } from './liveness-step';
import { recoveryStepFor } from './submit-recovery';
import { bankAccountBackStep } from './bank-account-nav';
import { addressBackStep } from './address-step-nav';
import { stepAfterCapture } from './post-capture';
import { stepBeforeSupportingDocuments } from './supporting-documents-nav';
import { verifiedIdsFromState } from './supporting-documents';

// A multi-ID flow with no selfie walks from the last ID's capture straight on
// to the steps after it. Every ID was committed on the way out, which clears
// the working capture, so Back onto the capture screen used to land on an
// empty screen. It must step back into the last ID with its captures intact.

const NUMBER_ONLY = new Set(['bvn']);
const config = {
  country: 'NG',
  enableSelfie: false,
  bankAccount: { enabled: true },
  multiId: { count: 3, minPassed: 2 },
  getIdTypeDefinition: (idType: string) => ({ requiresDocumentCapture: !NUMBER_ONLY.has(idType) }),
};

/** Captures one ID and commits it, as the capture screens do. */
function captureAndCommit(
  state: VerificationState,
  idType: string,
  nextStep: VerificationState['currentStep'],
): VerificationState {
  const numberOnly = NUMBER_ONLY.has(idType);
  const captured: VerificationState = {
    ...state,
    selectedIdType: idType,
    idNumber: numberOnly ? '22222222222' : '',
    documentFrontImage: numberOnly ? null : `data:image/jpeg;base64,${idType.toUpperCase()}`,
    mediaIds: { ...state.mediaIds, documentFront: numberOnly ? undefined : `med_${idType}` },
  };
  return verificationReducer(captured, { type: 'COMMIT_MULTI_ID_SLOT', payload: { nextStep } });
}

/** Walks three IDs, the last one a document, to the step after the capture. */
function walkThreeIds(lastId = 'passport'): VerificationState {
  let state: VerificationState = { ...initialVerificationState, selectedCountry: 'NG' };
  state = captureAndCommit(state, 'bvn', 'id-type');
  state = captureAndCommit(state, 'nin_slip', 'id-type');
  const ids = ['NG/bvn', 'NG/nin_slip', `NG/${lastId}`];
  return captureAndCommit(state, lastId, stepAfterCapture(config, ids));
}

describe('Back from the bank account step on a multi-ID flow with no selfie', () => {
  it('reaches the bank step with every ID committed and nothing left on the capture', () => {
    const state = walkThreeIds();
    expect(state.currentStep).toBe('bank-account');
    expect(state.multiIdSlots.map((s) => s.idType)).toEqual(['bvn', 'nin_slip', 'passport']);
    expect(state.selectedIdType).toBeNull();
    expect(state.documentFrontImage).toBeNull();
  });

  it('lands on the last ID\'s capture review with its capture restored', () => {
    const state = walkThreeIds();
    const back = verificationReducer(
      state,
      backToStepAction(bankAccountBackStep(config, state), config, state),
    );
    expect(back.currentStep).toBe('document-capture');
    expect(back.selectedIdType).toBe('passport');
    expect(back.documentFrontImage).toBe('data:image/jpeg;base64,PASSPORT');
    expect(back.mediaIds.documentFront).toBe('med_passport');
    // The earlier IDs stay committed; only the last one is reopened.
    expect(back.multiIdSlots.map((s) => s.idType)).toEqual(['bvn', 'nin_slip']);
    expect(back.multiIdSlotIndex).toBe(2);
  });

  it('lands on the number screen with the number restored when the last ID is number-only', () => {
    let state: VerificationState = { ...initialVerificationState, selectedCountry: 'NG' };
    state = captureAndCommit(state, 'passport', 'id-type');
    state = captureAndCommit(state, 'bvn', 'bank-account');
    const back = verificationReducer(
      state,
      backToStepAction(bankAccountBackStep(config, state), config, state),
    );
    expect(back.currentStep).toBe('id-input');
    expect(back.selectedIdType).toBe('bvn');
    expect(back.idNumber).toBe('22222222222');
  });

  it('carries on to the bank step again once the reopened ID is confirmed', () => {
    const reopened = verificationReducer(
      walkThreeIds(),
      backToStepAction('document-capture', config, walkThreeIds()),
    );
    const ids = ['NG/bvn', 'NG/nin_slip', 'NG/passport'];
    const again = verificationReducer(reopened, {
      type: 'COMMIT_MULTI_ID_SLOT',
      payload: { nextStep: stepAfterCapture(config, ids) },
    });
    expect(again.currentStep).toBe('bank-account');
    expect(again.multiIdSlots.map((s) => s.idType)).toEqual(['bvn', 'nin_slip', 'passport']);
  });
});

describe('Back onto the capture from every step after it on a multi-ID flow with no selfie', () => {
  it('steps into the last ID from Proof of Address, supporting documents, the address section and the questionnaire', () => {
    const state = walkThreeIds();
    const targets = [
      stepBeforeSupportingDocuments(config, state),
      addressBackStep(config, state, verifiedIdsFromState(state, config)),
      // Proof of Address and the questionnaire fall back to the same capture
      // screen when nothing else sits behind them.
      'document-capture' as const,
    ];
    for (const target of targets) {
      const back = verificationReducer(state, backToStepAction(target, config, state));
      expect(back.currentStep).toBe('document-capture');
      expect(back.selectedIdType).toBe('passport');
      expect(back.documentFrontImage).toBe('data:image/jpeg;base64,PASSPORT');
    }
  });
});

describe('Back on flows it must leave alone', () => {
  it('is a plain step change on a single-ID flow', () => {
    const state: VerificationState = { ...initialVerificationState, selectedIdType: 'passport' };
    expect(backToStepAction('document-capture', config, state)).toEqual({
      type: 'SET_STEP',
      payload: 'document-capture',
    });
  });

  it('is a plain step change when Back is not onto the capture', () => {
    const state = walkThreeIds();
    for (const step of ['liveness', 'proof-of-address', 'address-review', 'supporting-documents'] as const) {
      expect(backToStepAction(step, config, state)).toEqual({ type: 'SET_STEP', payload: step });
    }
  });
});

// The server can switch the selfie off for one ID (its per-ID `livenessCheck`)
// while the workflow keeps `enableSelfie` on. The capture screens then send the
// last ID straight on to the steps after it, so Back must not aim at a selfie
// that never ran.
const serverOffConfig = {
  ...config,
  enableSelfie: true,
  getIdTypeFeatures: (_country: string, idType: string) => ({ livenessCheck: idType !== 'passport' }),
};

/** Walks three IDs with the server config, the last one `lastId`. */
function walkThreeIdsServerOff(lastId: string): VerificationState {
  let state: VerificationState = { ...initialVerificationState, selectedCountry: 'NG' };
  state = captureAndCommit(state, 'bvn', 'id-type');
  state = captureAndCommit(state, 'nin_slip', 'id-type');
  const ids = ['NG/bvn', 'NG/nin_slip', `NG/${lastId}`];
  return captureAndCommit(state, lastId, stepAfterCapture(serverOffConfig, ids));
}

describe('Back on a multi-ID flow whose last ID has the selfie off on the server', () => {
  it('lands on the last ID\'s capture review from the bank account step, not the selfie', () => {
    const state = walkThreeIdsServerOff('passport');
    expect(state.currentStep).toBe('bank-account');
    const back = verificationReducer(
      state,
      backToStepAction(bankAccountBackStep(serverOffConfig, state), serverOffConfig, state),
    );
    expect(back.currentStep).toBe('document-capture');
    expect(back.selectedIdType).toBe('passport');
    expect(back.documentFrontImage).toBe('data:image/jpeg;base64,PASSPORT');
    expect(back.mediaIds.documentFront).toBe('med_passport');
    expect(back.multiIdSlots.map((s) => s.idType)).toEqual(['bvn', 'nin_slip']);
  });

  it('lands on the capture review from supporting documents, the address section, Proof of Address and the questionnaire', () => {
    const state = walkThreeIdsServerOff('passport');
    const targets = [
      stepBeforeSupportingDocuments(serverOffConfig, state),
      addressBackStep(serverOffConfig, state, verifiedIdsFromState(state, serverOffConfig)),
      // Proof of Address and the questionnaire back onto the capture leg with it.
      captureLegBackStep(serverOffConfig, state),
    ];
    for (const target of targets) {
      const back = verificationReducer(state, backToStepAction(target, serverOffConfig, state));
      expect(back.currentStep).toBe('document-capture');
      expect(back.selectedIdType).toBe('passport');
      expect(back.documentFrontImage).toBe('data:image/jpeg;base64,PASSPORT');
    }
  });

  it('still lands on the selfie when the LAST ID keeps it, whatever an earlier ID had', () => {
    // bvn (selfie on) last; passport (selfie off) earlier: the selfie ran.
    let state: VerificationState = { ...initialVerificationState, selectedCountry: 'NG' };
    state = captureAndCommit(state, 'passport', 'id-type');
    state = captureAndCommit(state, 'bvn', 'liveness');
    expect(bankAccountBackStep(serverOffConfig, state)).toBe('liveness');
    expect(stepBeforeSupportingDocuments(serverOffConfig, state)).toBe('liveness');
    expect(captureLegBackStep(serverOffConfig, state)).toBe('liveness');
  });
});

describe('Back on a single-ID flow and the selfie rule', () => {
  it('lands on the selfie when it ran, as before', () => {
    const state: VerificationState = { ...initialVerificationState, selectedIdType: 'nin_slip' };
    expect(bankAccountBackStep(serverOffConfig, state)).toBe('liveness');
    expect(backToStepAction(captureLegBackStep(serverOffConfig, state), serverOffConfig, state)).toEqual({
      type: 'SET_STEP',
      payload: 'liveness',
    });
  });

  it('is a plain step change onto the capture, which still holds its photo, when the server turned the selfie off', () => {
    const state: VerificationState = { ...initialVerificationState, selectedIdType: 'passport' };
    expect(backToStepAction(bankAccountBackStep(serverOffConfig, state), serverOffConfig, state)).toEqual({
      type: 'SET_STEP',
      payload: 'document-capture',
    });
  });

  it('reads the selfie switch the way the capture screens do', () => {
    expect(livenessRunsFor({ ...serverOffConfig, enableSelfie: false }, 'bvn')).toBe(false);
    expect(livenessRunsFor(serverOffConfig, 'passport')).toBe(false);
    expect(livenessRunsFor(serverOffConfig, 'bvn')).toBe(true);
    // No server row: the legacy prop decides.
    const noRow = { country: 'NG', getIdTypeFeatures: () => null };
    expect(livenessRunsFor(noRow, 'passport')).toBe(true);
    expect(livenessRunsFor({ ...noRow, enableLiveness: false }, 'passport')).toBe(false);
  });
});

// A multi-ID submission refused because a document photo is no longer usable.
// The server names no ID (a check's photo is claimed as part of its check, and
// the refusal carries at most the top-level key), so Go back reopens the LAST
// ID with its captures rather than an empty capture screen.
describe('Go back after a refused document photo on a multi-ID flow', () => {
  const order = ['consent', 'id-type', 'document-capture', 'liveness', 'bank-account', 'submitted'] as const;

  it.each(['documentFront', 'documentBack'])('reopens the last ID\'s capture with its photo for %s', (mediaKey) => {
    const state = { ...walkThreeIds(), currentStep: 'submitted' as const };
    const target = recoveryStepFor('invalid_media', order, { mediaKey });
    expect(target).toBe('document-capture');
    const back = verificationReducer(state, goBackAfterRefusalAction(target!, config, state));
    expect(back.currentStep).toBe('document-capture');
    expect(back.selectedIdType).toBe('passport');
    expect(back.documentFrontImage).toBe('data:image/jpeg;base64,PASSPORT');
    expect(back.mediaIds.documentFront).toBe('med_passport');
    expect(back.multiIdSlots.map((s) => s.idType)).toEqual(['bvn', 'nin_slip']);
  });

  it('is a plain step change on a single-ID flow, whose capture still holds its photo', () => {
    const state: VerificationState = {
      ...initialVerificationState,
      currentStep: 'submitted',
      selectedIdType: 'passport',
      documentFrontImage: 'data:image/jpeg;base64,PASSPORT',
    };
    expect(goBackAfterRefusalAction('document-capture', config, state)).toEqual({
      type: 'SET_STEP',
      payload: 'document-capture',
    });
  });

  it('is a plain step change for a refusal another step owns', () => {
    const state = { ...walkThreeIds(), currentStep: 'submitted' as const };
    expect(goBackAfterRefusalAction('bank-account', config, state)).toEqual({ type: 'SET_STEP', payload: 'bank-account' });
  });
});

describe('Back from a later check with one possible ID (2026-12-01)', () => {
  const config = { getIdTypeDefinition: (id: string) => ({ requiresDocumentCapture: id === 'passport' }) };
  const state = { multiIdSlots: [{ idType: 'passport' }] };

  it('steps into the previous check, since its picker would bounce straight back', () => {
    expect(backFromCheckAction('id-type', { index: 1, safeOptions: ['bvn'] }, config, state)).toEqual({
      type: 'UNCOMMIT_MULTI_ID_SLOT',
      payload: { step: 'document-capture' },
    });
  });

  it('goes to the picker when there is a choice to make, or on a first or single-ID check', () => {
    // Flagged as Back, so a list of one steps on back past itself (2026-12-02).
    const toPicker = { type: 'SET_STEP', payload: 'id-type', back: true };
    expect(backFromCheckAction('id-type', { index: 1, safeOptions: ['bvn', 'nin'] }, config, state)).toEqual(toPicker);
    expect(backFromCheckAction('id-type', { index: 0, safeOptions: ['bvn'] }, config, { multiIdSlots: [] })).toEqual(toPicker);
    expect(backFromCheckAction('id-type', null, config, state)).toEqual(toPicker);
  });
});

