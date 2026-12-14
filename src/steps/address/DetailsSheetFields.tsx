'use client';

import React from 'react';
import { CountryFlag } from '../../components/CountryFlag';
import { Input } from '../../components/ui/input';
import { FieldLabel } from '../../components/ui/field';
import { useText } from '../../i18n';
import { useFlowLanguage } from '../../i18n/useFlowLanguage';
import { regionCountryName } from '../../lib/regions';

/**
 * The edit-details form fields (200-line split from DetailsSheet). Every
 * field is EDITABLE, OkHi-style (user decision 2026-08-31): the map's answer
 * prefills each area field, and the applicant can correct anything it got
 * wrong. A prefill only becomes their claim once they EDIT the field — an
 * untouched default is never submitted as typed.
 */
/** undefined = never touched (the map's prefill shows); '' = cleared. The
 *  distinction is what lets an applicant DELETE a wrong prefill without the
 *  field refilling itself under their cursor. */
export interface DetailValues {
  propertyNumber: string;
  street?: string;
  unit?: string;
  propertyName: string;
  directions: string;
  neighbourhood?: string;
  city?: string;
  state?: string;
  postcode?: string;
}

export type DetailPatch = Partial<DetailValues>;

export function Field({
  id,
  label,
  value,
  placeholder,
  maxLength,
  disabled,
  required,
  helper,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  maxLength: number;
  disabled?: boolean;
  /** Workflow-required (addressCollection.fields): aria-required, and the
   *  pin step's Continue holds until it is filled. */
  required?: boolean;
  helper?: string;
  onChange: (value: string) => void;
}) {
  const t = useText();
  // One label convention on every field (user decision 2026-12-11): a
  // required field has a plain label and aria-required, an optional one the
  // "Optional" tag, never an asterisk. The label row wraps, so a long label
  // and its tag stay inside a half-width column.
  return (
    <div className="space-y-2.5">
      <FieldLabel htmlFor={id} optional={required ? null : t('business.optional')} className="leading-tight">
        {label}
      </FieldLabel>
      <Input
        id={id}
        aria-required={required || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        className="h-11 rounded-xl"
      />
      {helper && <p className="text-xs text-muted-foreground">{helper}</p>}
    </div>
  );
}

export function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    // Sentence case, as the chip intro's labels (2026-12-02): capitals
    // shouted over the fields they introduce.
    <p className="text-[13px] font-semibold text-muted-foreground">
      {children}
    </p>
  );
}

/** Read-only country tile: the flow's country is a fact of the verification,
 *  not an address field. Shaped like its sibling fields (label above, h-11
 *  box) so the grid stays rhythmic, but toned as information — muted fill,
 *  a flag, and no cursor pretending it edits. */
export function CountryRow({ country }: { country: string | null }) {
  const t = useText();
  const { code: language } = useFlowLanguage();
  if (!country) return null;
  // The ISO code stands in where DisplayNames is unavailable.
  const name = regionCountryName(country, language);
  return (
    <div className="space-y-1.5">
      <span className="block text-sm font-medium leading-tight">{t('address.details.country')}</span>
      <div className="flex h-11 items-center gap-2 rounded-xl border border-border/60 bg-muted/30 px-3">
        <CountryFlag code={country} className="h-5 w-5 shrink-0" />
        <span className="truncate text-sm font-medium">{name}</span>
      </div>
      <p className="text-xs text-muted-foreground">{t('address.details.country.hint')}</p>
    </div>
  );
}

/** The "Area and region" section (split from DetailsSheet, 200-line rule).
 *  Each field honours its workflow mode: 'off' hides it, 'required' makes it
 *  required, 'optional' tags it. */
export function AreaFields({
  modes,
  values,
  parts,
  shown,
  country,
  disabled,
  onChange,
}: {
  modes: Record<'neighbourhood' | 'city' | 'state' | 'postcode', 'off' | 'optional' | 'required'>;
  values: DetailValues;
  /** The map's answer — the prefill each area field shows while untouched. */
  parts: { area?: string | null; city?: string | null; state?: string | null; postcode?: string | null } | null;
  shown: (typed: string | undefined, part: string | null | undefined) => string;
  country: string | null;
  disabled?: boolean;
  onChange: (patch: DetailPatch) => void;
}) {
  const t = useText();
  const all = [modes.neighbourhood, modes.city, modes.state, modes.postcode];
  if (all.every((m) => m === 'off')) return null;
  return (
    <div className="space-y-3">
      <SectionHeading>{t('address.details.areaSection')}</SectionHeading>
      {modes.neighbourhood !== 'off' && (
        <Field
          id="address-neighbourhood"
          label={t('address.details.neighbourhood')}
          value={shown(values.neighbourhood, parts?.area)}
          placeholder={t('address.details.neighbourhood.placeholder')}
          maxLength={80}
          disabled={disabled}
          required={modes.neighbourhood === 'required'}
          onChange={(v) => onChange({ neighbourhood: v })}
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        {modes.city !== 'off' && (
          <Field
            id="address-city"
            label={t('address.details.city')}
            value={shown(values.city, parts?.city)}
            placeholder={t('address.details.city.placeholder')}
            maxLength={80}
            disabled={disabled}
            required={modes.city === 'required'}
            onChange={(v) => onChange({ city: v })}
          />
        )}
        {modes.state !== 'off' && (
          <Field
            id="address-state"
            label={t('address.details.state')}
            value={shown(values.state, parts?.state)}
            placeholder={t('address.details.state.placeholder')}
            maxLength={80}
            disabled={disabled}
            required={modes.state === 'required'}
            onChange={(v) => onChange({ state: v })}
          />
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {modes.postcode !== 'off' && (
          <Field
            id="address-postcode"
            label={t('address.details.postcode')}
            value={shown(values.postcode, parts?.postcode)}
            placeholder={t('address.details.postcode.placeholder')}
            maxLength={12}
            disabled={disabled}
            required={modes.postcode === 'required'}
            onChange={(v) => onChange({ postcode: v })}
          />
        )}
        <CountryRow country={country} />
      </div>
    </div>
  );
}
