'use client';

import React, { useMemo, useState } from 'react';
import { ChevronRight, Search } from './icons';
import { cn } from '../lib/utils';
import { FlagMark } from './CountryFlag';
import { groupCountriesByRegion, regionCountryName, type Region } from '../lib/regions';
import { useText } from '../i18n';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import type { AnyCountry } from '../types/config';
import { pinSuggestedRows } from '../lib/id-country-suggestions';

/** Continent headers, from the text catalogue. */
export const REGION_KEYS: Record<Region, string> = {
  Africa: 'selectDocument.region.africa',
  Europe: 'selectDocument.region.europe',
  Americas: 'selectDocument.region.americas',
  'Middle East': 'selectDocument.region.middleEast',
  'Asia & Pacific': 'selectDocument.region.asiaPacific',
  Other: 'selectDocument.region.other',
};

/**
 * Searchable, region-grouped country picker for the country-select step. Used
 * when a workflow offers many countries (Global Documents) — a flat 200-country
 * list is unusable, so this adds a pinned search box and continent headers over
 * a bounded scroll area. Big touch targets (this is a primary step, not a form
 * field): a 40px flag in a 72px row, the same on React Native and Flutter, so a
 * thumb lands on the row it aimed at. SVG flags for cross-platform consistency.
 */
export function CountryRegionPicker({
  countries,
  selected,
  suggested,
  onPick,
}: {
  countries: string[];
  selected: string | null;
  /**
   * The likely countries for the ID (lib/id-country-suggestions.ts): lifted
   * out of their continents to the very top and tagged "Suggested", so the
   * countries most likely to be the person's are the first thing they see
   * rather than something to scroll for. None is picked for them.
   */
  suggested: readonly string[];
  onPick: (country: AnyCountry) => void;
}) {
  const t = useText();
  const { code: language } = useFlowLanguage();
  const [query, setQuery] = useState('');
  const { pinned, groups } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visible = q
      ? countries.filter(
          (c) => regionCountryName(c, language).toLowerCase().includes(q) || c.toLowerCase().includes(q),
        )
      : countries;
    // Still subject to the search: typing narrows to what was asked for rather
    // than keeping a row that does not match it.
    const split = pinSuggestedRows(visible, suggested);
    return { pinned: split.pinned, groups: groupCountriesByRegion(split.rest, language) };
  }, [countries, query, suggested, language]);

  return (
    // Fill the parent (the step body is flex-col h-full): search pinned, list
    // flexes to the remaining height with its own scroll.
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 items-center gap-2 rounded-xl border border-input bg-background px-3">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('selectDocument.country.search')}
          aria-label={t('general.country.search')}
          className="h-12 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
        />
      </div>

      {/* Out over the sheet body's p-6 (VerificationModal), so the scrollbar
          runs down the sheet's edge rather than beside the cards, and the
          list scrolls to the sheet's bottom instead of stopping above it. */}
      <div className="-mx-6 -mb-6 min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-6">
        {pinned.length > 0 && (
          <div className="flex flex-col gap-2">
            {pinned.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onPick(code as AnyCountry)}
                className={cn(
                  'flex w-full items-center gap-4 rounded-xl border p-4 text-start transition-colors',
                  selected === code
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/40'
                    : 'border-border hover:border-primary/40 hover:bg-muted/40',
                )}
              >
                <FlagMark code={code} title={regionCountryName(code, language)} />
                <span className="flex-1 text-base font-medium">{regionCountryName(code, language)}</span>
                <SuggestedTag label={t('selectDocument.country.suggested')} />
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground rtl:-scale-x-100" />
              </button>
            ))}
          </div>
        )}
        {groups.length === 0 && pinned.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{t('selectDocument.country.noResults')}</p>
        ) : (
          groups.map((group) => (
            <div key={group.region} className="space-y-2">
              <p className="px-1 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                {REGION_KEYS[group.region] ? t(REGION_KEYS[group.region]) : group.region}
              </p>
              <div className="flex flex-col gap-2">
                {group.countries.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => onPick(c.code)}
                    className={cn(
                      'flex w-full items-center gap-4 rounded-xl border p-4 text-start transition-colors',
                      selected === c.code
                        ? 'border-primary bg-primary/5 ring-1 ring-primary/40'
                        : 'border-border hover:border-primary/40 hover:bg-muted/40',
                    )}
                  >
                    <FlagMark code={c.code} title={c.name} />
                    <span className="flex-1 text-base font-medium">{c.name}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground rtl:-scale-x-100" />
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/** The "Suggested" pill on a pinned row: a likely country, never an answer. */
export function SuggestedTag({ label }: { label: string }) {
  return (
    <span className="shrink-0 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
      {label}
    </span>
  );
}
