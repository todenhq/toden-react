import { describe, expect, it } from 'vitest';
import { groupCountriesByRegion, regionCountryName } from './regions';
import { businessCountryName } from './business';
import { registrationNumberHint } from './registration-hint';
import { documentName } from './document-names';
import { shortDocumentLabel } from './document-label';
import { nfcIntroCopy } from './nfc-intro';
import { nfcStageLabel } from './nfc-read-stages';
import { validateIdNumber } from '../utils/validators';
import { DEFAULT_TEXTS } from '../i18n/catalogue';
import type { TextFn } from '../i18n/types';

// The helpers that name countries or build sentences take the flow's language
// (or its t), with English as the default so existing callers read the same.

/** A t() that marks every text it returns, to show the helper asked for it by key. */
const marked: TextFn = (key, vars) => `[${key}${vars ? ` ${JSON.stringify(vars)}` : ''}]`;

describe('country names in the flow language', () => {
  it('names a country in the language asked for, English by default', () => {
    expect(regionCountryName('DE')).toBe('Germany');
    expect(regionCountryName('de', 'fr')).toBe('Allemagne');
    expect(businessCountryName('DE', 'es')).toBe('Alemania');
  });

  it('groups and sorts the names in that language', () => {
    const [europe] = groupCountriesByRegion(['DE', 'AT'], 'fr');
    expect(europe!.countries.map((c) => c.name)).toEqual(['Allemagne', 'Autriche']);
  });

  it('adds the English article only in English', () => {
    const business = { key: 'business', label: 'Business verification', inputLabel: 'Registration number', placeholder: '' };
    expect(registrationNumberHint('US', business).tip).toMatch(/registry in the United States\./);
    expect(registrationNumberHint('US', business, undefined, 'fr').tip).toMatch(/registry in États-Unis\./);
  });
});

describe('document names', () => {
  it('translates a name the SDK knows and leaves any other as it is', () => {
    expect(documentName('International Passport', marked)).toBe('[selectDocument.name.internationalPassport]');
    expect(documentName('Ghana Card', marked)).toBe('Ghana Card');
    expect(documentName("Driver's Licence")).toBe("Driver's Licence");
    expect(shortDocumentLabel('passport', 'International Passport', marked)).toBe('[selectDocument.name.passport]');
  });

  // Core sent "Driver's License" before 2026-12-09 and "Driver's Licence"
  // after it; the name made up from the `drivers-license` key has no apostrophe.
  it("reads a driver's licence through one key in either spelling", () => {
    for (const name of ["Driver's Licence", "Driver's License"]) {
      expect(documentName(name)).toBe("Driver's Licence");
      expect(documentName(name, marked)).toBe('[selectDocument.name.driversLicense]');
    }
    for (const name of ['Drivers Licence', 'Drivers License']) {
      expect(documentName(name)).toBe('Drivers Licence');
      expect(documentName(name, marked)).toBe('[selectDocument.name.driversLicenseNoApostrophe]');
    }
  });

  it('keeps every mapped name equal to its key’s English', () => {
    for (const name of ['Passport', 'National ID', "Voter's Card (PVC)", 'Phone number']) {
      expect(documentName(name)).toBe(name);
    }
    expect(DEFAULT_TEXTS['selectDocument.name.votersCardPvc']).toBe("Voter's Card (PVC)");
  });

  it('checks a typed number in the flow language', () => {
    expect(validateIdNumber('NG', 'bvn', '12a').message).toBe('BVN must contain only digits');
    expect(validateIdNumber('NG', 'passport', 'x').message).toBe('Invalid Passport format (e.g. A12345678)');
    expect(validateIdNumber('NG', 'passport', 'x', marked).message).toBe(
      '[selectDocument.validation.format {"label":"[selectDocument.name.passport]","example":"A12345678"}]',
    );
    expect(validateIdNumber('KE', 'national-id', ' ', marked).message).toBe('[selectDocument.validation.required]');
  });
});

describe('the chip step in the flow language', () => {
  it('reads every line of the intro through t', () => {
    const copy = nfcIntroCopy({ passport: false, platform: 'other', needsCode: true }, marked);
    expect(copy.title).toBe('[nfc.intro.titleCard]');
    expect(copy.rows.map((r) => r.caption)).toEqual([
      '[nfc.intro.photoPageCaption]',
      '[nfc.intro.layCardFlatCaption]',
      '[nfc.intro.restOther]',
      '[nfc.intro.holdStillCard]',
    ]);
    expect(nfcStageLabel('readingPhoto', marked)).toBe('[nfc.stage.readingPhoto]');
  });
});
