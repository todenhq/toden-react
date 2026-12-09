import { parsePhoneNumberFromString } from 'libphonenumber-js/min';

// ---------------------------------------------------------------------------
// The countries suggested for the ID, on a flow that offers several (user
// decision 2026-12-08). A mirror of the React Native SDK's
// lib/id-country-suggestions.ts and Flutter's config/id_country_suggestions.dart;
// the three run the shared vectors in sdk-flutter/test/id_country_suggestions_vectors.json.
//
// The ID's country used to open already picked: the app's country, else the
// visitor's IP country. People took it as answered. Nigerians in South Africa
// got South Africa and verified a Nigerian ID against it. So nothing is picked
// for them now: the likely countries are OFFERED, side by side, and the person
// taps the one on their ID.
//
// The signals, in the order they are offered, the ones about WHO the person is
// before the ones about WHERE they are:
//  1. the country the app passed (`country` on a multi-country flow);
//  2. the country of a phone number the person gave or the app passed;
//  3. the workflow's primary country (first in its list, starred in the
//     builder): the business's own word on who its users are (2026-12-08);
//  4. the visitor's IP country;
//  5. the browser's language region.
// Only countries the flow offers, each once, at most MAX_ID_COUNTRY_SUGGESTIONS.
//  Signals that disagree are the
// point: a Nigerian number on a South African connection shows both.
// ---------------------------------------------------------------------------

/** How many countries are suggested at most: past three it is a list, not a suggestion. */
export const MAX_ID_COUNTRY_SUGGESTIONS = 3;

const ISO2 = /^[A-Z]{2}$/;

export interface IdCountrySignals {
  /** The countries the flow offers for the ID. */
  offered: readonly string[];
  /** The country the app passed, when the flow offers several. */
  appCountry?: string | null;
  /** Countries of phone numbers the person gave or the app passed, best first. */
  phoneCountries?: readonly (string | null | undefined)[];
  /** The visitor's IP country. */
  geoCountry?: string | null;
  /** Regions of the browser's languages, best first. */
  localeRegions?: readonly (string | null | undefined)[];
  /** The workflow's primary country: the first in its list, starred in the builder. */
  primaryCountry?: string | null;
}

/** PURE. The countries to suggest, in the order to show them; upper-case ISO-2. */
export function idCountrySuggestions(signals: IdCountrySignals): string[] {
  const offered = new Set(signals.offered.map((code) => code.trim().toUpperCase()));
  const picked: string[] = [];
  const add = (raw: string | null | undefined): void => {
    const code = raw?.trim().toUpperCase();
    if (!code || !ISO2.test(code) || !offered.has(code) || picked.includes(code)) return;
    if (picked.length < MAX_ID_COUNTRY_SUGGESTIONS) picked.push(code);
  };
  add(signals.appCountry);
  for (const code of signals.phoneCountries ?? []) add(code);
  add(signals.primaryCountry);
  add(signals.geoCountry);
  for (const code of signals.localeRegions ?? []) add(code);
  return picked;
}

/**
 * PURE. The country the ID row opens on, or null to open empty (user decision
 * 2026-12-08). Only the person or the business may fill it in: the country the
 * app passed, else the country of a phone number they gave, else the
 * workflow's primary country. The IP country and the device region only suggest: they say where the person is, not where
 * their ID is from, which is the mistake that started this.
 */
export function idCountryPreselect(signals: Pick<IdCountrySignals, 'offered' | 'appCountry' | 'phoneCountries' | 'primaryCountry'>): string | null {
  const offered = new Set(signals.offered.map((code) => code.trim().toUpperCase()));
  for (const raw of [signals.appCountry, ...(signals.phoneCountries ?? []), signals.primaryCountry]) {
    const code = raw?.trim().toUpperCase();
    if (code && ISO2.test(code) && offered.has(code)) return code;
  }
  return null;
}

/** PURE. The country of an international phone number (+234…), or null. */
export function phoneCountry(phone: string | null | undefined): string | null {
  const trimmed = phone?.trim();
  if (!trimmed?.startsWith('+')) return null;
  try {
    return parsePhoneNumberFromString(trimmed)?.country ?? null;
  } catch {
    return null;
  }
}

/** The regions of the browser's languages (en-NG → NG), best first. */
export function browserLocaleRegions(): string[] {
  if (typeof navigator === 'undefined') return [];
  const regions: string[] = [];
  for (const lang of navigator.languages ?? [navigator.language]) {
    try {
      const region = new Intl.Locale(lang).region?.toUpperCase();
      if (region && ISO2.test(region)) regions.push(region);
    } catch {
      // A malformed tag; the next may do.
    }
  }
  return regions;
}

/**
 * PURE. The suggested countries lifted out of `visible`, in the order they are
 * suggested, and the rest in their own order. A suggestion the search (or the
 * flow) has left out is not pinned, so typing still narrows to what was asked.
 */
export function pinSuggestedRows<T extends string>(
  visible: readonly T[],
  suggested: readonly string[],
): { pinned: T[]; rest: T[] } {
  const byCode = new Map(visible.map((code) => [code.toUpperCase(), code]));
  const pinned = suggested.map((code) => byCode.get(code.toUpperCase())).filter((code): code is T => code != null);
  const lifted = new Set<string>(pinned);
  return { pinned, rest: visible.filter((code) => !lifted.has(code)) };
}
