'use client';

// The registry region, for the countries that file companies per state or
// emirate (the US, India, Canada, the UAE). Shared by the name search and by
// registration-number entry when the workflow offers no search: the register is
// asked ONE region at a time, so the number alone does not name a company there.
// Its last option, "My state or region isn't listed", opens the typed-in form,
// and a federal register in the list is named under the select
// (lib/business-region.ts).
import { useEffect, useState } from 'react';
import { CountryFlag } from './CountryFlag';
import { FieldInfoTip } from './FieldInfoTip';
import { UiSelect } from './UiSelect';
import { Label } from './ui/label';
import { Field } from './ui/field';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { useText } from '../i18n';
import { REGION_NOT_LISTED, federalRegion, regionFieldValue, type BusinessRegion } from '../lib/business-region';

export type { BusinessRegion };

/** The country's registry regions; empty when it has a single register. */
export function useBusinessRegions(country: string): BusinessRegion[] {
  const config = useVerificationConfig();
  const [regions, setRegions] = useState<BusinessRegion[]>([]);
  useEffect(() => {
    let cancelled = false;
    setRegions([]);
    if (!country) return undefined;
    config.api
      .businessRegions(country)
      .then((r) => {
        if (!cancelled) setRegions(r.regions ?? []);
      })
      // An empty list means "do not ask", which is also the safe answer when
      // the catalogue is unreachable: the register says so on its own.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [country, config.api]);
  return regions;
}

export function BusinessRegionField({
  country,
  regions,
  region,
  notListed = false,
  onRegion,
}: {
  country: string;
  regions: BusinessRegion[];
  region: string;
  /** "My state or region isn't listed" is the answer. */
  notListed?: boolean;
  /** A region code, or REGION_NOT_LISTED. */
  onRegion: (value: string) => void;
}) {
  const t = useText();
  if (regions.length === 0) return null;
  const federal = federalRegion(regions);
  return (
    <Field
      id="business-region"
      label={t('business.search.regionLabel')}
      required
      hint={federal ? t('business.search.regionFederalHint', { name: federal.name }) : null}
      // Why a region at all: most registers are national, so a person asked
      // for a state can reasonably wonder which one (FieldInfoTip.tsx).
      labelSlot={
        <FieldInfoTip label={t('business.search.regionLabel')} text={t('business.search.regionHint')}>
          <Label htmlFor="business-region">
            {t('business.search.regionLabel')}
          </Label>
        </FieldInfoTip>
      }
    >
      {(control) => (
        // Searchable: fifty US states unfiltered is a scroll-and-hunt for a
        // word the person already knows how to spell. The flag is the
        // country's, because every option here belongs to it.
        <UiSelect
          id={control.id}
          value={regionFieldValue({ subdivisionCode: region, regionNotListed: notListed }) || undefined}
          options={[
            ...regions.map((r) => ({
              value: r.code,
              label: r.name,
              icon: <CountryFlag code={country} className="h-6 w-6 shrink-0" />,
            })),
            { value: REGION_NOT_LISTED, label: t('business.search.regionNotListed'), footer: true },
          ]}
          onChange={onRegion}
          searchable
          placeholder={t('business.search.regionPlaceholder')}
          aria-label={t('business.search.regionLabel')}
          aria-describedby={control['aria-describedby']}
          aria-required
        />
      )}
    </Field>
  );
}
