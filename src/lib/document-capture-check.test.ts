import { describe, expect, it } from 'vitest';
import { defaultText } from '../i18n/translate';
import {
  CAPTURE_CHECK_CONTINUE_ANYWAY,
  CAPTURE_CHECK_TITLE,
  captureCheckProblems,
  captureProblemMessage,
  captureProblemMessages,
  captureProblemSides,
  captureRetakeLabel, canContinueAnyway, hasWrongCountry, type DocumentCaptureCheckResult } from './document-capture-check';

describe('captureCheckProblems', () => {
  it('asks only about what a detector looked for and did not find', () => {
    expect(
      captureCheckProblems([
        { side: 'back', face: null, barcode: false },
        { side: 'front', face: false, barcode: null },
      ]),
    ).toEqual([
      { side: 'front', kind: 'no_face' },
      { side: 'back', kind: 'no_barcode' },
    ]);
  });

  it('ignores answers that are fine, unchecked or missing', () => {
    expect(
      captureCheckProblems([{ side: 'front', face: true, barcode: null }, null, { side: 'back', face: null, barcode: true }]),
    ).toEqual([]);
  });
});

describe('a document cut off at the frame', () => {
  it('asks for a retake of that side on false, listed before the face and the barcode', () => {
    const problems = captureCheckProblems([
      { side: 'back', face: null, barcode: false, complete: false },
      { side: 'front', face: false, barcode: null, complete: false },
    ]);
    expect(problems).toEqual([
      { side: 'front', kind: 'not_complete' },
      { side: 'front', kind: 'no_face' },
      { side: 'back', kind: 'not_complete' },
      { side: 'back', kind: 'no_barcode' },
    ]);
    expect(captureProblemSides(problems)).toEqual(['front', 'back']);
    expect(captureProblemMessages([{ side: 'back', kind: 'not_complete' }])).toEqual([
      "We couldn't see the whole of your ID. Retake it with all four corners inside the frame and a little space around the edges.",
    ]);
  });

  it('asks nothing on true, null, or an older server that does not send it', () => {
    const problems = captureCheckProblems([
      { side: 'front', face: null, barcode: null, complete: null },
      { side: 'back', face: null, barcode: null, complete: true },
      { side: 'front', face: true, barcode: null },
    ]);
    expect(problems).toEqual([]);
    expect(captureProblemSides(problems)).toEqual([]);
  });
});

describe('copy', () => {
  it('says what to fix, mirrored word for word across the SDKs', () => {
    expect(captureProblemMessage('no_face')).toBe(
      "We couldn't see the face in the photo on the front of your ID. Retake it in good light, with the ID out of any plastic cover and no glare over the photo.",
    );
    expect(captureProblemMessage('no_barcode')).toBe(
      "We couldn't read the barcode on the back of your ID. Retake it with the ID out of any plastic cover, flat, filling the frame and with no glare over the barcode.",
    );
    expect(CAPTURE_CHECK_TITLE).toBe('Check your photos');
    expect(CAPTURE_CHECK_CONTINUE_ANYWAY).toBe('Continue anyway');
  });

  it('labels a retake by how the photo was taken', () => {
    expect(captureRetakeLabel('front', false)).toBe('Retake front');
    expect(captureRetakeLabel('back', true)).toBe('Replace back');
  });

  it('offers each side once and each message once', () => {
    const problems = [
      { side: 'front' as const, kind: 'no_barcode' as const },
      { side: 'back' as const, kind: 'no_barcode' as const },
    ];
    expect(captureProblemSides(problems)).toEqual(['front', 'back']);
    expect(captureProblemMessages(problems)).toHaveLength(1);
  });

  it('never uses an em dash', () => {
    const copy = [
      captureProblemMessage('no_face'),
      captureProblemMessage('no_barcode'),
      captureProblemMessage('not_complete'),
      CAPTURE_CHECK_TITLE,
      CAPTURE_CHECK_CONTINUE_ANYWAY,
    ];
    for (const text of copy) expect(text).not.toContain('—');
  });
});

describe('canContinueAnyway', () => {
  it('never lets a cut-off document through: the verification would fail it', () => {
    expect(canContinueAnyway([{ side: 'front', kind: 'not_complete' }])).toBe(false);
    expect(canContinueAnyway([{ side: 'front', kind: 'no_face' }, { side: 'back', kind: 'not_complete' }])).toBe(false);
  });

  it('still lets a missed face or barcode through, since a detector can miss', () => {
    expect(canContinueAnyway([{ side: 'front', kind: 'no_face' }])).toBe(true);
    expect(canContinueAnyway([{ side: 'back', kind: 'no_barcode' }])).toBe(true);
    expect(canContinueAnyway([])).toBe(true);
  });
});

// A document from another country (2026-11-27): the capture check's `country`
// answer, from the document's machine-readable zone.
describe('a document from another country', () => {
  const result = (over: Partial<DocumentCaptureCheckResult>): DocumentCaptureCheckResult => ({
    side: 'front', face: null, barcode: null, complete: null, ...over,
  });

  it('comes first, before a cut-off document, whichever side said so', () => {
    const problems = captureCheckProblems([result({ complete: false }), result({ side: 'back', country: false })]);
    expect(problems[0]).toEqual({ side: 'back', kind: 'wrong_country' });
    expect(problems.map((p) => p.kind)).toContain('not_complete');
  });

  it('blocks: there is no continuing past it', () => {
    expect(canContinueAnyway(captureCheckProblems([result({ country: false })]))).toBe(false);
    expect(hasWrongCountry(captureCheckProblems([result({ country: false })]))).toBe(true);
  });

  it('never acts on true, null or an older server that does not say', () => {
    expect(captureCheckProblems([result({ country: true }), result({ side: 'back', country: null })])).toEqual([]);
    expect(captureCheckProblems([result({})])).toEqual([]);
  });

  it('names the selected country, with no em dash', () => {
    const message = captureProblemMessage('wrong_country', defaultText, 'South Africa');
    expect(message).toBe("This document isn't from South Africa. Use a document issued in South Africa, or change the country you picked.");
    expect(message).not.toContain('—');
  });
});
