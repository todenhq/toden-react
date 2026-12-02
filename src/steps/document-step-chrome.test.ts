import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEXTS } from '../i18n/catalogue';

// The "Required: {document}" band under the document step's header was removed
// (2026-12-01). The header already names the document and, on a two-sided ID,
// the side ("Scan Back of Your …"), and for a generic ID the band read
// "Required: ID Document". Its texts were never customisable and are retired.

const step = readFileSync(new URL('./DocumentCaptureStep.tsx', import.meta.url).pathname, 'utf8');

describe('document step chrome', () => {
  it('draws no required-document band under the header', () => {
    expect(step).not.toMatch(/uploadDocument\.(badge\.|progress)/);
  });

  it('keeps the band\'s released texts, unused (a key is never removed)', () => {
    for (const key of [
      'uploadDocument.badge.required',
      'uploadDocument.badge.frontSide',
      'uploadDocument.badge.backSide',
      'uploadDocument.progress',
    ]) {
      expect(DEFAULT_TEXTS[key], key).toBeTypeOf('string');
    }
  });

  it('still names the side in the header on a two-sided document', () => {
    expect(DEFAULT_TEXTS['uploadDocument.title.scanFront']).toContain('Front');
    expect(DEFAULT_TEXTS['uploadDocument.title.frontCaptured']).toContain('Front');
    expect(DEFAULT_TEXTS['uploadDocument.title.scanBack']).toContain('Back');
  });
});
