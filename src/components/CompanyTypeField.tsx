'use client';

// The company type, as a choice of the register country's own types.
//
// Where the country has a catalogue of company types, the field is the select
// the rest of the business form uses (the region field's), listing them in
// their own names plus "Other", which opens a text box for anything else.
// Where it has none, or the catalogue is unreachable, it is the plain text
// box. The rules live in lib/company-types.ts. Mirrors the RN SDK's
// CompanyTypeField and the Flutter SDK's BusinessCompanyTypeField.
import { useEffect, useState } from 'react';
import { Input } from './ui/input';
import { UiSelect } from './UiSelect';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { useText } from '../i18n';
import {
  COMPANY_TYPE_OTHER,
  companyTypeAfterPick,
  companyTypeSelection,
  loadCompanyTypes,
} from '../lib/company-types';

// A list this long is easier to type into than to scroll.
const SEARCH_FROM = 8;

/** The register country's company types; empty until (and unless) known. */
export function useCompanyTypes(country: string): string[] {
  const config = useVerificationConfig();
  const [types, setTypes] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    setTypes([]);
    void loadCompanyTypes((code) => config.api.businessCompanyTypes(code), country).then((list) => {
      if (!cancelled) setTypes(list);
    });
    return () => {
      cancelled = true;
    };
  }, [country, config.api]);
  return types;
}

interface FieldProps {
  /** The `<Label htmlFor>` target. */
  id: string;
  value: string;
  placeholder: string;
  /** Marks the field `aria-required` (the label carries no marker). */
  required?: boolean;
  /** The line under the field (its hint or error), by id. */
  describedBy?: string;
  onChange: (value: string) => void;
}

/** The field for the company's register country, its types read once. */
export function CountryCompanyTypeField({ country, ...props }: FieldProps & { country: string }) {
  return <CompanyTypeField types={useCompanyTypes(country)} {...props} />;
}

/** The picker of `types` plus "Other", or the text box when there are none. */
export function CompanyTypeField({ types, id, value, placeholder, required, describedBy, onChange }: FieldProps & { types: string[] }) {
  const t = useText();
  const [otherChosen, setOtherChosen] = useState(false);
  const textBox = (inputId: string, other: boolean) => (
    <Input
      id={inputId}
      placeholder={placeholder}
      value={value}
      autoFocus={other && otherChosen}
      aria-required={required || undefined}
      aria-describedby={describedBy}
      // The visible label names the select; this box needs its own name.
      aria-label={other ? t('business.companyInfo.companyType.label') : undefined}
      onChange={(e) => {
        // Typing keeps "Other" chosen, even text that spells a listed type.
        if (other) setOtherChosen(true);
        onChange(e.target.value);
      }}
    />
  );
  if (types.length === 0) return textBox(id, false);

  const selection = companyTypeSelection(value, types, otherChosen);
  return (
    <div className="space-y-2">
      <UiSelect<string>
        id={id}
        value={selection ?? undefined}
        options={[
          ...types.map((type) => ({ value: type, label: type })),
          { value: COMPANY_TYPE_OTHER, label: t('business.companyInfo.companyType.other') },
        ]}
        onChange={(option) => {
          const next = companyTypeAfterPick(option, value, types);
          setOtherChosen(next.other);
          if (next.value !== value) onChange(next.value);
        }}
        searchable={types.length >= SEARCH_FROM}
        aria-describedby={describedBy}
        aria-required={required}
        aria-label={t('business.companyInfo.companyType.label')}
        title={t('business.companyInfo.companyType.label')}
      />
      {selection === COMPANY_TYPE_OTHER && textBox(`${id}-other`, true)}
    </div>
  );
}
