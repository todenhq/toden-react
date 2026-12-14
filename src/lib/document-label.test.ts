import { describe, expect, it } from 'vitest';
import { shortDocumentLabel } from './document-label';
import { inSentence } from '../components/ready-primer-content';
import { defaultText } from '../i18n';

// Outside the picker the PVC is "voter's card" (user, 2026-12-11), as on
// Flutter: "Checking your voter's card", not "your permanent voter's card".
describe('the short name of a document', () => {
  it("calls Nigeria's Permanent Voter's Card a voter's card", () => {
    expect(shortDocumentLabel('pvc', "Permanent Voter's Card")).toBe("Voter's Card");
    expect(defaultText('uploadDocument.handover.title', { document: inSentence(shortDocumentLabel('pvc', "Permanent Voter's Card")) }))
      .toBe("Checking your voter's card");
  });

  it('keeps every other name as before', () => {
    expect(shortDocumentLabel('passport', 'International Passport')).toBe('Passport');
    expect(shortDocumentLabel('voters', "Voter's Card")).toBe("Voter's Card");
    expect(shortDocumentLabel('nin', 'National ID Card')).toBe('National ID Card');
  });
});
