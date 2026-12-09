import { describe, expect, it } from 'vitest';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';
import {
  CAPTURE_CHECK_CONTINUE_ANYWAY,
  CAPTURE_CHECK_TITLE,
  captureCheckProblems,
  captureProblemMessage,
  captureProblemMessages,
  captureProblemSides,
  captureRetakeLabel, canContinueAnyway, canSwitchDocumentCountry, captureDocumentNounKey, hasWrongCountry,
  captureFooter, holderNationality, issuerIsOffered, issuingCountryOf, nationalityOf, wrongCountryComparison, wrongCountryCopy, wrongCountryIssuer,
  type DocumentCaptureCheckResult, type DocumentCountrySwitchInput } from './document-capture-check';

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

// The server names the issuing country (2026-12-01), so the notice can switch to it.
describe('the country that issued the document', () => {
  const result = (over: Partial<DocumentCaptureCheckResult>): DocumentCaptureCheckResult => ({
    side: 'front', face: null, barcode: null, complete: null, ...over,
  });

  it('is read only beside country: false, as an upper-case ISO-2 code', () => {
    expect(issuingCountryOf(result({ country: false, issuingCountry: 'gh' }))).toBe('GH');
    expect(issuingCountryOf(result({ country: false, issuingCountry: ' NG ' }))).toBe('NG');
    expect(issuingCountryOf(result({ country: true, issuingCountry: 'GH' }))).toBeNull();
    expect(issuingCountryOf(result({ country: null, issuingCountry: 'GH' }))).toBeNull();
    expect(issuingCountryOf(result({ country: false }))).toBeNull();
    expect(issuingCountryOf(result({ country: false, issuingCountry: null }))).toBeNull();
    expect(issuingCountryOf(result({ country: false, issuingCountry: 'GHA' }))).toBeNull();
    expect(issuingCountryOf(null)).toBeNull();
  });

  it('rides on every wrong-country problem: the first one any side names', () => {
    const problems = captureCheckProblems([
      result({ country: false }),
      result({ side: 'back', country: false, issuingCountry: 'GH' }),
    ]);
    expect(problems).toEqual([
      { side: 'front', kind: 'wrong_country', issuingCountry: 'GH' },
      { side: 'back', kind: 'wrong_country', issuingCountry: 'GH' },
    ]);
    expect(wrongCountryIssuer(problems)).toBe('GH');
  });

  it('takes the front before the back when both name one', () => {
    const problems = captureCheckProblems([
      result({ country: false, issuingCountry: 'KE' }),
      result({ side: 'back', country: false, issuingCountry: 'GH' }),
    ]);
    expect(wrongCountryIssuer(problems)).toBe('KE');
  });

  it('is absent from an older server, which only says the document is from elsewhere', () => {
    const problems = captureCheckProblems([result({ country: false })]);
    expect(problems).toEqual([{ side: 'front', kind: 'wrong_country' }]);
    expect(wrongCountryIssuer(problems)).toBeNull();
    expect(wrongCountryIssuer([{ side: 'front', kind: 'no_face' }])).toBeNull();
  });
});

describe('canSwitchDocumentCountry', () => {
  const base: DocumentCountrySwitchInput = {
    issuer: 'GH',
    idType: 'passport',
    countryOptions: ['NG', 'GH', 'KE'],
    countries: [{ country: 'NG' }, { country: 'GH' }, { country: 'KE', idTypes: ['national-id'] }],
    serverIdTypes: [
      { country: 'NG', idType: 'passport' },
      { country: 'GH', idType: 'passport' },
      { country: 'KE', idType: 'passport' },
      { country: 'KE', idType: 'national-id' },
    ],
    multiId: false,
  };

  it('switches when the country is offered with the same ID type', () => {
    expect(canSwitchDocumentCountry(base)).toBe(true);
  });

  it('not to a country the picker does not offer', () => {
    expect(canSwitchDocumentCountry({ ...base, issuer: 'ZA' })).toBe(false);
    expect(canSwitchDocumentCountry({ ...base, countryOptions: [] })).toBe(false);
  });

  it('not when the server does not grant that ID type there', () => {
    expect(canSwitchDocumentCountry({ ...base, idType: 'drivers-license' })).toBe(false);
  });

  it("not when the country's pinned list leaves that ID type out", () => {
    expect(canSwitchDocumentCountry({ ...base, issuer: 'KE' })).toBe(false);
    expect(canSwitchDocumentCountry({ ...base, issuer: 'KE', idType: 'national-id' })).toBe(true);
  });

  it("falls back to the flow's own list for a country without one, and an empty list pins nothing", () => {
    expect(canSwitchDocumentCountry({ ...base, rootIdTypes: ['national-id'] })).toBe(false);
    expect(canSwitchDocumentCountry({ ...base, rootIdTypes: ['passport'] })).toBe(true);
    expect(canSwitchDocumentCountry({ ...base, countries: [{ country: 'GH', idTypes: [] }] })).toBe(true);
  });

  it('never in a multi-ID run, nor without an issuer or an ID type', () => {
    expect(canSwitchDocumentCountry({ ...base, multiId: true })).toBe(false);
    expect(canSwitchDocumentCountry({ ...base, issuer: null })).toBe(false);
    expect(canSwitchDocumentCountry({ ...base, idType: null })).toBe(false);
  });

  it('matches country codes whatever their case', () => {
    expect(canSwitchDocumentCountry({ ...base, countryOptions: ['gh'], serverIdTypes: [{ country: 'gh', idType: 'passport' }] })).toBe(true);
    expect(issuerIsOffered('GH', ['gh'])).toBe(true);
    expect(issuerIsOffered(null, ['GH'])).toBe(false);
  });
});

describe('wrong-country copy', () => {
  const names: Record<string, string> = { NG: 'Nigeria', GH: 'Ghana', ZA: 'South Africa' };
  const name = (code: string) => names[code] ?? code;
  const input = {
    issuer: 'GH' as string | null,
    picked: 'NG',
    idType: 'passport' as string | null,
    canSwitch: true,
    issuerOffered: true,
    canChangeCountry: true,
  };

  it('offers the switch, without promising the photos in words (user request 2026-12-01)', () => {
    expect(wrongCountryCopy(input, undefined, name)).toEqual({
      title: 'This passport is from Ghana',
      subtitle: 'You chose Nigeria.',
      body: 'Switch to Ghana to continue with this passport.',
    });
    expect(JSON.stringify(wrongCountryCopy(input, undefined, name))).not.toContain('photos are kept');
  });

  it('names the document by its type', () => {
    expect(wrongCountryCopy({ ...input, idType: 'drivers-license' }, undefined, name).title).toBe(
      "This driver's licence is from Ghana",
    );
    expect(wrongCountryCopy({ ...input, idType: 'national-id' }, undefined, name).title).toBe('This ID is from Ghana');
    expect(captureDocumentNounKey(null)).toBe('uploadDocument.check.doc.id');
  });

  it('says when the issuing country is not offered', () => {
    const copy = wrongCountryCopy({ ...input, issuer: 'ZA', canSwitch: false, issuerOffered: false }, undefined, name);
    expect(copy.title).toBe('This passport is from South Africa');
    expect(copy.body).toBe("South Africa isn't offered in this verification. Use a document issued in Nigeria.");
  });

  it('points at the picked country when an older server names no issuer', () => {
    expect(wrongCountryCopy({ ...input, issuer: null, canSwitch: false }, undefined, name)).toEqual({
      title: "This document isn't from Nigeria",
      subtitle: null,
      body: 'Use a document issued in Nigeria, or choose another country.',
    });
    expect(
      wrongCountryCopy({ ...input, issuer: null, canSwitch: false, canChangeCountry: false }, undefined, name).body,
    ).toBe('Use a document issued in Nigeria.');
  });

  it('never uses an em dash', () => {
    const variants = [
      wrongCountryCopy(input, undefined, name),
      wrongCountryCopy({ ...input, canSwitch: false, issuerOffered: false }, undefined, name),
      wrongCountryCopy({ ...input, issuer: null }, undefined, name),
    ];
    for (const copy of variants) expect(JSON.stringify(copy)).not.toContain('—');
  });
});

describe("the sheet's comparison of the two countries", () => {
  const names: Record<string, string> = { NG: 'Nigeria', GH: 'Ghana' };
  const name = (code: string) => names[code] ?? code;

  it('captions the chosen country and the document by its word', () => {
    expect(wrongCountryComparison({ issuer: 'GH', picked: 'NG', idType: 'passport' }, undefined, name)).toEqual({
      picked: { code: 'NG', caption: 'You chose', name: 'Nigeria' },
      document: { code: 'GH', caption: 'Your passport', name: 'Ghana' },
    });
    expect(wrongCountryComparison({ issuer: 'GH', picked: 'NG', idType: 'drivers-license' }, undefined, name)?.document.caption).toBe(
      "Your driver's licence",
    );
    expect(wrongCountryComparison({ issuer: 'GH', picked: 'NG', idType: null }, undefined, name)?.document.caption).toBe('Your ID');
  });

  it('is left out when the server names no issuer, or no country was chosen', () => {
    expect(wrongCountryComparison({ issuer: null, picked: 'NG', idType: 'passport' }, undefined, name)).toBeNull();
    expect(wrongCountryComparison({ issuer: 'GH', picked: '', idType: 'passport' }, undefined, name)).toBeNull();
  });

  it("reads the flow's own words", () => {
    const t: TextFn = (key, vars) => `${key}${vars?.doc ? `:${vars.doc}` : ''}`;
    expect(wrongCountryComparison({ issuer: 'GH', picked: 'NG', idType: 'passport' }, t, name)).toMatchObject({
      picked: { caption: 'uploadDocument.check.youChose' },
      document: { caption: 'uploadDocument.check.yourDoc:uploadDocument.check.doc.passport' },
    });
  });
});

describe('what the review footer shows', () => {
  const wrong = { side: 'front' as const, kind: 'wrong_country' as const, issuingCountry: 'GH' };
  const noFace = { side: 'front' as const, kind: 'no_face' as const };

  it('opens the sheet for a document from another country', () => {
    expect(captureFooter([wrong], false)).toEqual({ kind: 'wrong_country', sheetOpen: true });
  });

  it('leaves the reminder, sheet closed, once it is put away', () => {
    expect(captureFooter([wrong], true)).toEqual({ kind: 'wrong_country', sheetOpen: false });
  });

  it('gives a wrong country the sheet when other problems come with it', () => {
    expect(captureFooter([wrong, noFace], false)).toEqual({ kind: 'wrong_country', sheetOpen: true });
  });

  it('keeps the inline notice for the other problems, and Continue for none', () => {
    expect(captureFooter([noFace], false)).toEqual({ kind: 'notice' });
    expect(captureFooter([{ side: 'back', kind: 'not_complete' }], true)).toEqual({ kind: 'notice' });
    expect(captureFooter([], false)).toEqual({ kind: 'continue' });
  });
});

// ─── The holder's nationality (kyc-core docs/VOICE_GUIDANCE.md, "Who speaks", 2026-12-08) ─

describe("the holder's nationality from the capture check", () => {
  const card = (over: Partial<DocumentCaptureCheckResult> = {}): DocumentCaptureCheckResult => ({
    side: 'back', face: null, barcode: null, ...over,
  });

  it('keeps a real ISO-2 code from any side, upper case', () => {
    expect(nationalityOf(card({ country: true, nationality: 'ng' }))).toBe('NG');
    expect(holderNationality([null, card({ side: 'front' }), card({ country: true, nationality: 'ng' })])).toBe('NG');
  });

  it('keeps nothing from an older server, or from an answer that is not a country code', () => {
    expect(holderNationality([card()])).toBeNull();
    expect(holderNationality([card({ nationality: null })])).toBeNull();
    expect(holderNationality([card({ nationality: 'Nigerian' })])).toBeNull();
    expect(holderNationality([card({ nationality: 'NGA' })])).toBeNull();
    expect(holderNationality([card({ nationality: 42 })])).toBeNull();
    expect(holderNationality([])).toBeNull();
  });
});

describe('a blurry document (2026-12-08)', () => {
  // The verification fails a document too blurry to read, so it is taken
  // again before submitting, with no way past it.
  it('asks for a retake after a cut-off document, and never lets it through', () => {
    const problems = captureCheckProblems([{ side: 'front', face: null, barcode: null, complete: false, sharp: false }]);
    expect(problems.map((p) => p.kind)).toEqual(['not_complete', 'blurry']);
    expect(canContinueAnyway([{ side: 'front', kind: 'blurry' }])).toBe(false);
    expect(captureProblemMessage('blurry')).toMatch(/blurry/);
  });

  it('says nothing when the server did not measure the focus', () => {
    expect(captureCheckProblems([{ side: 'front', face: null, barcode: null }])).toEqual([]);
  });
});
