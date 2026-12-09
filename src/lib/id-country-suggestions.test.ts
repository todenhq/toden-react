import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { idCountryPreselect, idCountrySuggestions, phoneCountry, pinSuggestedRows } from './id-country-suggestions';
import { describeInMonorepo, sharedVectors } from '../__tests__/monorepo';

// ─── The shared vectors (sdk-flutter/test/id_country_suggestions_vectors.json)
//
// The ID's country is suggested, never picked for the person (user decision
// 2026-12-08: Nigerians in South Africa kept the South Africa it opened on).
// The React Native and Flutter mirrors run the same file.

interface SuggestionVector {
  name: string;
  input: {
    offered: string[];
    appCountry: string | null;
    phoneCountries: (string | null)[];
    geoCountry: string | null;
    localeRegions: (string | null)[];
    primaryCountry: string | null;
  };
  expect: string[];
}
interface PreselectVector {
  name: string;
  input: { offered: string[]; appCountry: string | null; phoneCountries: (string | null)[]; primaryCountry: string | null };
  expect: string | null;
}
interface PhoneVector {
  phone: string | null;
  expect: string | null;
}

const shared = sharedVectors<{ suggestions: SuggestionVector[]; phones: PhoneVector[]; preselect: PreselectVector[] }>(
  'sdk-flutter/test/id_country_suggestions_vectors.json',
  { suggestions: [], phones: [], preselect: [] },
);

describeInMonorepo('idCountrySuggestions (shared vectors, web mirror)', () => {
  for (const v of shared.suggestions) {
    it(v.name, () => {
      expect(idCountrySuggestions(v.input)).toEqual(v.expect);
    });
  }
  for (const v of shared.preselect) {
    it(`opens on: ${v.name}`, () => {
      expect(idCountryPreselect(v.input)).toBe(v.expect);
    });
  }
  for (const v of shared.phones) {
    it(`reads the country of ${JSON.stringify(v.phone)}`, () => {
      expect(phoneCountry(v.phone)).toBe(v.expect);
    });
  }
});

describe('pinning the suggestions in a list', () => {
  it('lifts them out in the order suggested and keeps the rest in theirs', () => {
    expect(pinSuggestedRows(['GH', 'KE', 'NG', 'ZA'], ['ZA', 'NG'])).toEqual({ pinned: ['ZA', 'NG'], rest: ['GH', 'KE'] });
  });

  it('does not pin a suggestion the search left out', () => {
    expect(pinSuggestedRows(['NG'], ['ZA', 'NG'])).toEqual({ pinned: ['NG'], rest: [] });
  });
});

describe('nothing is picked for the person', () => {
  const src = join(new URL('.', import.meta.url).pathname, '..');
  const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

  it("the combined ID step opens on the person's country or none, its menu listing the suggestions first", () => {
    const field = read('steps/IdCountryField.tsx');
    // Filled in only from the person (the app's country or their phone).
    expect(field).toMatch(/const preselect = useIdCountryPreselect\(options\);/);
    expect(field).toMatch(/if \(!state\.selectedCountry && preselect\) dispatch\(\{ type: 'SET_COUNTRY_AUTO', payload: preselect \}\)/);
    expect(field).toMatch(/value=\{state\.selectedCountry \?\? null\}/);
    expect(field).toMatch(/suggested=\{suggestions\}/);
    const menu = read('components/CountrySummarySelect.tsx');
    // The suggestions are pinned before the answer held and the location.
    expect(menu.indexOf('for (const raw of suggested ?? [])')).toBeLessThan(menu.indexOf('tag: copy.selected'));
    const step = read('steps/IdTypeStep.tsx');
    expect(step).toMatch(/const awaitingCountry = countryHere && !state\.selectedCountry;/);
    expect(step).toMatch(/awaitingCountry \? \(\s*<p[^>]*>\{t\('selectDocument\.country\.suggestedHint'\)\}/);
  });

  it("the country step marks no row until a pick, the app's country included", () => {
    const step = read('steps/CountrySelectStep.tsx');
    expect(step).toMatch(/const selected = state\.selectedCountry \?\? null;/);
    expect(step).not.toMatch(/config\.appCountry/);
    expect(step).toMatch(/useIdCountrySuggestions\(options\)/);
  });
});
