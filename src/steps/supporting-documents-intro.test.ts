import { describe, expect, it } from 'vitest';
import { supportingDocumentsIntro } from './supporting-documents-intro';

const req = (n: number) => Array.from({ length: n }, () => ({ required: true }));
const opt = (n: number) => Array.from({ length: n }, () => ({ required: false }));

describe('supportingDocumentsIntro', () => {
  // What a person wants to know is how many they have to produce before they
  // can go on, not how to read an asterisk.
  it('says what is needed when everything is', () => {
    expect(supportingDocumentsIntro(req(1))).toBe('We need this document to continue. Upload it below.');
    expect(supportingDocumentsIntro(req(3))).toBe(
      'We need all 3 of these documents to continue. Upload one for each item below.',
    );
  });

  it('says the step can be skipped when nothing is compulsory', () => {
    expect(supportingDocumentsIntro(opt(1))).toContain('You can skip it.');
    expect(supportingDocumentsIntro(opt(2))).toContain('You can skip the rest.');
  });

  // No asterisk to explain (user decision 2026-12-11): each optional
  // document carries its own "Optional" tag.
  it('counts the required ones when the list is mixed', () => {
    expect(supportingDocumentsIntro([...req(1), ...opt(2)])).toBe(
      'We need 1 of these 3 documents to continue. Upload the ones marked Optional if you have them.',
    );
    expect(supportingDocumentsIntro([...req(2), ...opt(1)])).toBe(
      'We need 2 of these 3 documents to continue. Upload the ones marked Optional if you have them.',
    );
  });

  it('never mentions an asterisk', () => {
    for (const slots of [req(2), opt(2), [...req(1), ...opt(2)]]) {
      expect(supportingDocumentsIntro(slots)).not.toContain('*');
    }
  });

  // No "document(s)": a plural in brackets is what copy does instead of
  // knowing the number, and here the number is known.
  it('never hedges the plural', () => {
    for (const slots of [req(1), req(2), opt(1), opt(3), [...req(1), ...opt(1)]]) {
      expect(supportingDocumentsIntro(slots)).not.toContain('(s)');
    }
  });
});
