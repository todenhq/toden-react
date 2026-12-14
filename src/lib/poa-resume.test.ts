import { describe, expect, it } from 'vitest';
import { initialVerificationState, verificationReducer } from '../context/VerificationContext';
import type { VerificationAction, VerificationState } from '../context/types';
import { progressFromState } from './session-progress';
import { poaProgress, restoredPoa } from './poa-resume';

// The documents a phone takes for the computer (lib/phone-capture.ts) make the
// trip as session progress: upload ids the server holds, never the bytes. The
// computer restores them and shows and submits them as its own.

const run = (actions: VerificationAction[], from: VerificationState = initialVerificationState) =>
  actions.reduce(verificationReducer, from);

/** The phone's progress as the computer's poll hands it back: through JSON, as on the wire. */
const handedBack = (phone: VerificationState) => JSON.parse(JSON.stringify(progressFromState(phone)));

const restoreOnComputer = (progress: unknown, flow?: { business?: boolean }) =>
  run([{ type: 'RESTORE_PROGRESS', payload: progress as never, ...(flow ? { flow } : {}) }]);

describe('the proof of address a phone took', () => {
  const phone = run([
    { type: 'SET_MEDIA_ID', payload: { mediaType: 'proofOfAddress', mediaId: 'med_poa' } },
    { type: 'SET_POA_DOCUMENT', payload: { documentType: 'bank_statement', fileName: 'statement.jpg' } },
    { type: 'SET_POA_COUNTRY', payload: 'GH' },
    { type: 'SET_STEP', payload: 'address-collection' },
  ]);

  it('comes back as its upload, its kind and its country, never its file name', () => {
    const progress = handedBack(phone);
    expect(progress.mediaIds).toEqual({ proofOfAddress: 'med_poa' });
    expect(progress.data.proofOfAddress).toEqual({ documentType: 'bank_statement', country: 'GH' });
    expect(JSON.stringify(progress)).not.toContain('statement.jpg');
  });

  it('is the computer\'s own once restored, ready to submit', () => {
    const computer = restoreOnComputer(handedBack(phone));
    expect(computer.currentStep).toBe('address-collection');
    expect(computer.mediaIds.proofOfAddress).toBe('med_poa');
    expect(computer.poaDocumentType).toBe('bank_statement');
    expect(computer.poaCountry).toBe('GH');
  });
});

describe('the supporting documents a phone took', () => {
  it('come back as their uploads, a drawn signature included, and are the computer\'s own', () => {
    const phone = run([
      {
        type: 'SET_SUPPORTING_DOCUMENTS',
        payload: [
          { type: 'payslip', mediaId: 'med_pay', fileName: 'payslip.jpg', method: 'uploaded' },
          { type: 'declaration', mediaId: 'med_sig', method: 'drawn' },
        ],
      },
      { type: 'SET_STEP', payload: 'proof-of-address' },
    ]);
    const computer = restoreOnComputer(handedBack(phone));
    expect(computer.currentStep).toBe('proof-of-address');
    expect(computer.supportingDocuments).toEqual([
      { type: 'payslip', mediaId: 'med_pay', method: 'uploaded' },
      { type: 'declaration', mediaId: 'med_sig', method: 'drawn' },
    ]);
  });
});

describe('the company documents a phone took', () => {
  it('come back as their uploads, with the people read off them, and are the computer\'s own', () => {
    const document = { type: 'incorporation_certificate' as const, mediaId: 'med_cert', fileName: 'certificate.jpg', group: 'registration' };
    const phone = run([
      { type: 'SET_BUSINESS_APPLICATION', payload: { documents: [document], documentPeople: { med_cert: [] } } },
      { type: 'SET_STEP', payload: 'business-key-people' },
    ]);
    const computer = restoreOnComputer(handedBack(phone), { business: true });
    expect(computer.currentStep).toBe('business-key-people');
    expect(computer.businessApplication.documents).toEqual([document]);
    expect(computer.businessApplication.documentPeople).toEqual({ med_cert: [] });
  });
});

describe('the saved proof of address', () => {
  it('is saved only beside an upload', () => {
    expect(poaProgress({ mediaIds: {}, poaDocumentType: 'utility_bill', poaCountry: 'NG' })).toBeUndefined();
    expect(poaProgress({ mediaIds: { proofOfAddress: 'med' }, poaDocumentType: null, poaCountry: null })).toBeUndefined();
  });

  it.each([[null], ['bill'], [[]], [{ documentType: 'passport', country: 'nigeria' }]])(
    'restores nothing from %j',
    (saved) => {
      expect(restoredPoa(saved)).toEqual({});
    },
  );
});
