import { describe, expect, it } from 'vitest';
import vectors from './language-vectors.json';
import { SUPPORTED_LANGUAGES } from './languages.g';
import { isRightToLeft, matchLanguage, resolveLanguage } from './language';
import { LANGUAGE_PACKS } from './locales';

describe('flow language', () => {
  it.each(vectors.cases)('resolves %j', ({ requested, device, expected }) => {
    expect(resolveLanguage(requested, device)).toBe(expected);
  });

  it('matches every supported code to itself, in any case', () => {
    for (const { code } of SUPPORTED_LANGUAGES) {
      expect(matchLanguage(code)).toBe(code);
      expect(matchLanguage(code.toUpperCase())).toBe(code);
    }
  });

  it('knows the right-to-left languages', () => {
    expect(['ar', 'he', 'fa'].every(isRightToLeft)).toBe(true);
    expect(isRightToLeft('en')).toBe(false);
  });

  it('has a pack loader for every language but English', () => {
    const codes = SUPPORTED_LANGUAGES.map((l) => l.code).filter((c) => c !== vectors.base);
    expect(Object.keys(LANGUAGE_PACKS).sort()).toEqual(codes.sort());
  });
});
