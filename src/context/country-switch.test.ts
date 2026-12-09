import { describe, expect, it } from 'vitest';
import { verificationReducer, initialVerificationState } from './VerificationContext';
import type { VerificationState } from './types';

// A document from another country (2026-12-01): the capture check names the
// country that issued it, and the server keeps its reading. Switching to that
// country must keep the photos and their uploads, or the applicant is sent back
// to scan a document the server has already read.

const captured = (over: Partial<VerificationState> = {}): VerificationState => ({
  ...initialVerificationState,
  selectedCountry: 'NG',
  selectedIdType: 'passport',
  documentFrontImage: 'data:image/jpeg;base64,FRONT',
  documentBackImage: 'data:image/jpeg;base64,BACK',
  mediaIds: { documentFront: 'med_front', documentBack: 'med_back', selfie: 'med_selfie' },
  currentStep: 'document-capture',
  ...over,
});

describe('SWITCH_DOCUMENT_COUNTRY', () => {
  it('takes the new country and keeps the ID type, the photos and their uploads', () => {
    const next = verificationReducer(captured(), { type: 'SWITCH_DOCUMENT_COUNTRY', payload: 'GH' });
    expect(next.selectedCountry).toBe('GH');
    expect(next.countryAutoPicked).toBe(false);
    expect(next.selectedIdType).toBe('passport');
    expect(next.documentFrontImage).toBe('data:image/jpeg;base64,FRONT');
    expect(next.documentBackImage).toBe('data:image/jpeg;base64,BACK');
    expect(next.mediaIds).toEqual({ documentFront: 'med_front', documentBack: 'med_back', selfie: 'med_selfie' });
    expect(next.currentStep).toBe('document-capture');
  });

  it('where SET_COUNTRY would drop the ID type', () => {
    expect(verificationReducer(captured(), { type: 'SET_COUNTRY', payload: 'GH' }).selectedIdType).toBeNull();
  });

  it('is refused in a multi-ID run, whose committed IDs belong to the old country', () => {
    const state = captured({ multiIdSlots: [{ idType: 'nin' }], multiIdSlotIndex: 1 });
    expect(verificationReducer(state, { type: 'SWITCH_DOCUMENT_COUNTRY', payload: 'GH' })).toBe(state);
  });
});

describe('choosing a country after a document from another country', () => {
  const hinted = (over: Partial<VerificationState> = {}) =>
    captured({ countrySwitchHint: { country: 'GH', idType: 'passport' }, ...over });

  it("keeps the ID type and photos when the document's own country is picked", () => {
    const next = verificationReducer(hinted(), { type: 'SET_COUNTRY', payload: 'GH' });
    expect(next.selectedCountry).toBe('GH');
    expect(next.selectedIdType).toBe('passport');
    expect(next.documentFrontImage).toBe('data:image/jpeg;base64,FRONT');
    expect(next.mediaIds.documentBack).toBe('med_back');
    expect(next.countrySwitchHint).toBeNull();
    // Choosing the same ID again on the ID step changes nothing.
    expect(verificationReducer(next, { type: 'SELECT_ID_TYPE', payload: 'passport' })).toBe(next);
  });

  it('drops the photos for any other country, the original one included', () => {
    for (const country of ['KE', 'NG'] as const) {
      const next = verificationReducer(hinted(), { type: 'SET_COUNTRY', payload: country });
      expect(next.documentFrontImage).toBeNull();
      expect(next.documentBackImage).toBeNull();
      expect(next.mediaIds.documentFront).toBeUndefined();
      expect(next.mediaIds.selfie).toBe('med_selfie');
      expect(next.countrySwitchHint).toBeNull();
    }
  });

  it('drops them when the ID is chosen again without the switch', () => {
    const next = verificationReducer(hinted(), { type: 'SELECT_ID_TYPE', payload: 'passport' });
    expect(next.selectedIdType).toBe('passport');
    expect(next.documentFrontImage).toBeNull();
    expect(next.countrySwitchHint).toBeNull();
  });

  it('leaves SET_COUNTRY as it was with no hint', () => {
    const state = captured();
    const same = verificationReducer(state, { type: 'SET_COUNTRY', payload: 'NG' });
    expect(same.selectedIdType).toBe('passport');
    expect(same.documentFrontImage).toBe('data:image/jpeg;base64,FRONT');
    expect(verificationReducer(state, { type: 'SET_COUNTRY', payload: 'GH' }).selectedIdType).toBeNull();
  });

  it('can be set and forgotten', () => {
    const set = verificationReducer(captured(), {
      type: 'SET_COUNTRY_SWITCH_HINT',
      payload: { country: 'GH', idType: 'passport' },
    });
    expect(set.countrySwitchHint).toEqual({ country: 'GH', idType: 'passport' });
    expect(verificationReducer(set, { type: 'SET_COUNTRY_SWITCH_HINT', payload: null }).countrySwitchHint).toBeNull();
  });
});

// The holder's nationality (2026-12-08) is read off the document in hand, so it
// goes with that document and never outlives a new country or ID.
describe("the holder's nationality", () => {
  const held = captured({ holderNationality: 'NG' });

  it('is kept from the capture check, null included', () => {
    expect(verificationReducer(captured(), { type: 'SET_HOLDER_NATIONALITY', payload: 'NG' }).holderNationality).toBe('NG');
    expect(verificationReducer(held, { type: 'SET_HOLDER_NATIONALITY', payload: null }).holderNationality).toBeNull();
  });

  it('is cleared by a new country, a new ID type, a retry and a reset', () => {
    expect(verificationReducer(held, { type: 'SET_COUNTRY', payload: 'GH' }).holderNationality).toBeNull();
    expect(verificationReducer(held, { type: 'SET_COUNTRY_AUTO', payload: 'GH' }).holderNationality).toBeNull();
    expect(verificationReducer(held, { type: 'SELECT_ID_TYPE', payload: 'drivers-license' }).holderNationality).toBeNull();
    expect(verificationReducer(held, { type: 'RETRY' }).holderNationality).toBeNull();
    expect(verificationReducer(held, { type: 'RESET' }).holderNationality).toBeNull();
  });

  it('stays when the same document switches to its own country', () => {
    expect(verificationReducer(held, { type: 'SWITCH_DOCUMENT_COUNTRY', payload: 'GH' }).holderNationality).toBe('NG');
  });
});
