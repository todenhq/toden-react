'use client';

import React, { useEffect } from 'react';
import { CountrySummarySelect } from '../components/CountrySummarySelect';
import { useVerificationContext } from '../context/VerificationContext';
import { useText } from '../i18n';
import type { AnyCountry } from '../types/config';
import { recordCountryChoice } from '../lib/step-log';
import { useIdCountryPreselect } from './useIdCountrySuggestions';

/**
 * The country that issued the ID, at the top of the ID-type step: the
 * `combined` layout (lib/id-selection-layout.ts), in the summary row the
 * Proof of Address step uses. Changing it swaps the ID list beneath, as the
 * country step would have.
 *
 * It used to open on the app's country, else the visitor's IP country, and
 * people took that as answered: Nigerians in South Africa verified against
 * South Africa. Now (user decisions 2026-12-08) it opens on a country only
 * when the PERSON names it: the app's country, else their phone's
 * (useIdCountryPreselect). The IP and the browser region never fill it in;
 * with only those it opens empty. Either way the likely countries
 * (useIdCountrySuggestions.ts) are listed first in its menu, each tagged
 * "Suggested", the row itself looking as it always did. The opening pick is
 * marked automatic and is not recorded as the applicant's choice. Mirrors the
 * React Native SDK's screens/IdCountryField.tsx.
 */
export function IdCountryField({
  options,
  suggestions,
}: {
  options: AnyCountry[];
  /** The likely countries (useIdCountrySuggestions), listed first in the menu. */
  suggestions: readonly AnyCountry[];
}) {
  const { state, dispatch } = useVerificationContext();
  const pick = usePickIdCountry();
  const t = useText();
  const preselect = useIdCountryPreselect(options);

  useEffect(() => {
    if (!state.selectedCountry && preselect) dispatch({ type: 'SET_COUNTRY_AUTO', payload: preselect });
  }, [state.selectedCountry, preselect, dispatch]);

  return (
    <CountrySummarySelect
      countries={options}
      value={state.selectedCountry ?? null}
      label={t('selectDocument.country.label')}
      suggested={suggestions}
      onPick={(code) => pick(code as AnyCountry)}
      copy={{
        placeholder: t('selectDocument.country.placeholder'),
        change: t('selectDocument.country.change'),
        choose: t('selectDocument.country.choose'),
        search: t('selectDocument.country.search'),
        noMatches: t('selectDocument.country.noResults'),
        selected: t('selectDocument.country.selected'),
        yourLocation: t('selectDocument.country.yourLocation'),
        suggested: t('selectDocument.country.suggested'),
      }}
    />
  );
}

/** A country the applicant chose for the ID, from the row or a suggestion. */
export function usePickIdCountry(): (code: AnyCountry) => void {
  const { state, dispatch } = useVerificationContext();
  return (code) => {
    if (code === state.selectedCountry) return;
    recordCountryChoice(state.selectedCountry, code);
    dispatch({ type: 'SET_COUNTRY', payload: code });
  };
}
