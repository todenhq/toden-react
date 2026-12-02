import { describe, expect, it } from 'vitest';
import { chipAccessOf, firstChipAccess, type DocumentCaptureCheckResult } from './document-capture-check';

// The chip's access key on the capture check answer (Core 2026-12-01). The
// mobile SDKs turn it into the photo-page code their chip step reads; the web
// SDK reads no chip, so it only parses it, the same way. Synthetic values only.

const KEY = { documentNumber: 'X1234567', dateOfBirth: '900115', dateOfExpiry: '310620' };
const answer = (chipAccess: unknown, side: 'front' | 'back' = 'front'): DocumentCaptureCheckResult => ({
  side,
  face: true,
  barcode: null,
  chipAccess,
});

describe('chipAccessOf', () => {
  it('reads a well-formed key', () => {
    expect(chipAccessOf(answer(KEY))).toEqual(KEY);
  });

  it('upper-cases and trims the number, which may run past nine', () => {
    expect(chipAccessOf(answer({ ...KEY, documentNumber: ' ab12345678901 ' }))?.documentNumber).toBe('AB12345678901');
  });

  it('treats anything malformed as no key at all', () => {
    const bad: unknown[] = [
      undefined,
      null,
      'X1234567',
      {},
      { ...KEY, documentNumber: '' },
      { ...KEY, documentNumber: 'X1234<<<' },
      { ...KEY, documentNumber: 'X12-4567' },
      { ...KEY, documentNumber: 1234567 },
      { ...KEY, dateOfBirth: '90011' },
      { ...KEY, dateOfBirth: '1990-01-15' },
      { ...KEY, dateOfExpiry: '31062O' },
      { ...KEY, dateOfExpiry: 310620 },
      { documentNumber: 'X1234567', dateOfBirth: '900115' },
    ];
    for (const value of bad) expect(chipAccessOf(answer(value))).toBeNull();
    expect(chipAccessOf(null)).toBeNull();
  });
});

describe('firstChipAccess', () => {
  it('takes the first usable key, usually the front', () => {
    expect(
      firstChipAccess([
        null,
        answer(undefined),
        answer({ ...KEY, dateOfBirth: 'x' }),
        answer({ ...KEY, documentNumber: 'BACK0001' }, 'back'),
        answer({ ...KEY, documentNumber: 'LATER001' }, 'back'),
      ])?.documentNumber,
    ).toBe('BACK0001');
  });

  it('is null when none carried one', () => {
    expect(firstChipAccess([null, answer(undefined)])).toBeNull();
    expect(firstChipAccess([])).toBeNull();
  });
});
