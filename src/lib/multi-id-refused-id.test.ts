import { describe, expect, it } from 'vitest';
import { initialVerificationState, verificationReducer } from '../context/VerificationContext';
import type { VerificationState } from '../context/types';
import { goBackAfterRefusalAction } from './capture-back';
import { multiIdPlan, multiIdWireSlots } from './multi-id';
import { recoveryStepFor, refusedIdCheckOf, serverRefusalOf } from './submit-recovery';
import { VerificationApiError } from '../services/api';

// Two fixes on a multi-ID run:
// 1. Picking a DIFFERENT ID drops the earlier ID's photos, recordings and
//    number, so the new ID is never committed (or submitted) with them.
// 2. A refusal naming one ID's photo (`multiId<n>Front`, `idCheckIndex`) makes
//    Go back reopen THAT ID on its camera, not only the last one.

const NUMBER_ONLY = new Set(['nin', 'bvn']);
const config = {
  country: 'NG',
  multiId: { count: 2, minPassed: 2 },
  getIdTypeDefinition: (idType: string) => ({ requiresDocumentCapture: !NUMBER_ONLY.has(idType) }),
};
const serverIdTypes = [
  { country: 'NG', idType: 'passport' },
  { country: 'NG', idType: 'drivers_license' },
  { country: 'NG', idType: 'nin' },
];

/** A run-level capture every ID shares. */
const runLevel: VerificationState = {
  ...initialVerificationState,
  selectedCountry: 'NG',
  mediaIds: { selfie: 'med_selfie', proofOfAddress: 'med_poa', addressPhoto: 'med_door' },
};

/** A photographed ID captured into the working capture, as the capture screen does. */
function photographed(state: VerificationState, idType: string): VerificationState {
  const blob = new Blob([idType]);
  return {
    ...verificationReducer(state, { type: 'SELECT_ID_TYPE', payload: idType }),
    documentFrontImage: `data:image/jpeg;base64,${idType}-front`,
    documentBackImage: `data:image/jpeg;base64,${idType}-back`,
    documentFrontVideoBlob: blob,
    documentBackVideoBlob: blob,
    mediaIds: {
      ...state.mediaIds,
      documentFront: `med_${idType}_front`,
      documentBack: `med_${idType}_back`,
      documentFrontVideo: `med_${idType}_front_video`,
      documentBackVideo: `med_${idType}_back_video`,
    },
  };
}

describe('picking a different ID drops the earlier ID\'s evidence', () => {
  it('a number-only ID picked in place of a photographed one carries no photo', () => {
    const passport = photographed(runLevel, 'passport');
    const nin = verificationReducer(passport, { type: 'SELECT_ID_TYPE', payload: 'nin' });
    expect(nin.selectedIdType).toBe('nin');
    expect(nin.documentFrontImage).toBeNull();
    expect(nin.documentBackImage).toBeNull();
    expect(nin.documentFrontVideoBlob).toBeNull();
    expect(nin.documentBackVideoBlob).toBeNull();
    expect(nin.mediaIds.documentFront).toBeUndefined();
    expect(nin.mediaIds.documentBack).toBeUndefined();
    expect(nin.mediaIds.documentFrontVideo).toBeUndefined();
    expect(nin.mediaIds.documentBackVideo).toBeUndefined();
    // The run-level captures belong to every ID.
    expect(nin.mediaIds).toMatchObject({ selfie: 'med_selfie', proofOfAddress: 'med_poa', addressPhoto: 'med_door' });

    const typed = verificationReducer(nin, { type: 'SET_ID_NUMBER', payload: '12345678901' });
    const committed = verificationReducer(typed, { type: 'COMMIT_MULTI_ID_SLOT', payload: { nextStep: 'id-type' } });
    expect(multiIdWireSlots(committed.multiIdSlots)).toEqual([{ idType: 'nin', idNumber: '12345678901' }]);
  });

  it('a document ID picked after a number-only one does not carry its number', () => {
    const nin = verificationReducer(
      verificationReducer(runLevel, { type: 'SELECT_ID_TYPE', payload: 'nin' }),
      { type: 'SET_ID_NUMBER', payload: '12345678901' },
    );
    const passport = verificationReducer(nin, { type: 'SELECT_ID_TYPE', payload: 'passport' });
    expect(passport.idNumber).toBe('');
    const committed = verificationReducer(
      { ...passport, mediaIds: { ...passport.mediaIds, documentFront: 'med_passport_front' } },
      { type: 'COMMIT_MULTI_ID_SLOT', payload: { nextStep: 'id-type' } },
    );
    expect(multiIdWireSlots(committed.multiIdSlots)).toEqual([
      { idType: 'passport', documentFront: 'med_passport_front' },
    ]);
  });

  it('the same ID picked again keeps what it captured and its number', () => {
    const passport = { ...photographed(runLevel, 'passport'), idNumber: 'A1234567' };
    const again = verificationReducer(passport, { type: 'SELECT_ID_TYPE', payload: 'passport' });
    expect(again.idNumber).toBe('A1234567');
    expect(again.documentFrontImage).toBe('data:image/jpeg;base64,passport-front');
    expect(again.mediaIds).toEqual(passport.mediaIds);
  });
});

/** Two photographed IDs walked and committed, then refused at submission. */
function submittedTwoIds(): VerificationState {
  let state = photographed(runLevel, 'passport');
  state = verificationReducer(state, { type: 'COMMIT_MULTI_ID_SLOT', payload: { nextStep: 'id-type' } });
  state = photographed(state, 'drivers_license');
  state = verificationReducer(state, { type: 'COMMIT_MULTI_ID_SLOT', payload: { nextStep: 'liveness' } });
  return { ...state, currentStep: 'submitted', status: 'error' };
}

function refusal(body: Record<string, unknown>): VerificationApiError {
  return new VerificationApiError('One or more uploaded files are no longer available.', 400, 'invalid_media', body);
}

describe('Go back after a refusal that names one ID\'s photo', () => {
  it('reads the named ID off the refusal, and off a slot key alone', () => {
    const named = serverRefusalOf(refusal({ error: 'invalid_media', mediaKey: 'multiId0Front', idCheckIndex: 0, side: 'front' }));
    expect(named?.idCheck).toEqual({ index: 0, side: 'front' });
    expect(refusedIdCheckOf({ mediaKey: 'multiId1BackVideo' })).toEqual({ index: 1, side: 'back' });
    expect(refusedIdCheckOf({ mediaKey: 'documentFront' })).toBeNull();
    expect(serverRefusalOf(refusal({ error: 'invalid_media' }))?.idCheck).toBeNull();
    // A slot key is a document photo, so Go back aims at the capture.
    expect(recoveryStepFor('invalid_media', ['document-capture', 'liveness', 'submitted'], { mediaKey: 'multiId0Front' }))
      .toBe('document-capture');
  });

  it('refusal naming ID 1 of 2 reopens ID 1 on its camera with the refused side cleared', () => {
    const state = submittedTwoIds();
    const action = goBackAfterRefusalAction('document-capture', config, state, { index: 0, side: 'front' });
    const back = verificationReducer(state, action);

    expect(back.currentStep).toBe('document-capture');
    expect(back.selectedIdType).toBe('passport');
    // The refused front is retaken; the back that was fine is kept.
    expect(back.documentFrontImage).toBeNull();
    expect(back.mediaIds.documentFront).toBeUndefined();
    expect(back.documentFrontVideoBlob).toBeNull();
    expect(back.documentBackImage).toBe('data:image/jpeg;base64,passport-back');
    expect(back.mediaIds.documentBack).toBe('med_passport_back');
    // The second ID is held, still committed, behind the reopened one.
    expect(back.multiIdSlots).toEqual([]);
    expect(back.multiIdHeldSlots.map((s) => s.idType)).toEqual(['drivers_license']);
    expect(back.mediaIds.selfie).toBe('med_selfie');
    // Its commit is the run's last: Continue moves on, not to another picker.
    expect(multiIdPlan(config, back, serverIdTypes)).toMatchObject({ index: 0, last: true });

    // Recapture the front, as the capture screen does, and Continue.
    const retaken: VerificationState = {
      ...back,
      documentFrontImage: 'data:image/jpeg;base64,passport-front-2',
      mediaIds: { ...back.mediaIds, documentFront: 'med_passport_front_2' },
    };
    const done = verificationReducer(retaken, { type: 'COMMIT_MULTI_ID_SLOT', payload: { nextStep: 'liveness' } });
    expect(done.currentStep).toBe('liveness');
    expect(done.multiIdHeldSlots).toEqual([]);
    expect(done.multiIdSlotIndex).toBe(2);
    expect(multiIdWireSlots(done.multiIdSlots)).toEqual([
      { idType: 'passport', documentFront: 'med_passport_front_2', documentBack: 'med_passport_back' },
      { idType: 'drivers_license', documentFront: 'med_drivers_license_front', documentBack: 'med_drivers_license_back' },
    ]);
  });

  it('refusal naming the back of ID 2 reopens ID 2 with its front kept', () => {
    const state = submittedTwoIds();
    const back = verificationReducer(state, goBackAfterRefusalAction('document-capture', config, state, { index: 1, side: 'back' }));
    expect(back.selectedIdType).toBe('drivers_license');
    expect(back.documentFrontImage).toBe('data:image/jpeg;base64,drivers_license-front');
    expect(back.documentBackImage).toBeNull();
    expect(back.mediaIds.documentBack).toBeUndefined();
    expect(back.multiIdSlots.map((s) => s.idType)).toEqual(['passport']);
    expect(back.multiIdHeldSlots).toEqual([]);
  });

  it('a different ID picked for the reopened one walks the IDs after it again', () => {
    const state = submittedTwoIds();
    const back = verificationReducer(state, goBackAfterRefusalAction('document-capture', config, state, { index: 0, side: 'front' }));
    const changed = verificationReducer(back, { type: 'SELECT_ID_TYPE', payload: 'nin' });
    expect(changed.multiIdHeldSlots).toEqual([]);
    expect(changed.documentBackImage).toBeNull();
    expect(multiIdPlan(config, changed, serverIdTypes)).toMatchObject({ index: 0, last: false });
  });

  it('refusal naming no ID reopens the last ID, as before', () => {
    const state = submittedTwoIds();
    const back = verificationReducer(state, goBackAfterRefusalAction('document-capture', config, state, null));
    expect(back.selectedIdType).toBe('drivers_license');
    expect(back.multiIdSlots.map((s) => s.idType)).toEqual(['passport']);
    expect(back.multiIdHeldSlots ?? []).toEqual([]);
    expect(back.documentFrontImage).toBe('data:image/jpeg;base64,drivers_license-front');
  });
});
