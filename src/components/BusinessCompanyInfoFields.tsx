'use client';

import React from 'react';
import { Input } from './ui/input';
import { Field, FieldGroup, useErrorAfterBlur } from './ui/field';
import { DateField, isFutureIsoDate } from './DateField';
import type { CompanyInfoField, CompanyInfoMode } from '../types/business';
import { PhoneNumberInput } from './PhoneNumberInput';
import { CountryCompanyTypeField } from './CompanyTypeField';
import { isValidWebsite } from '../lib/website';
import { defaultCountry } from '../lib/country-default';
import { useText } from '../i18n';

export interface CompanyInfoValues {
  address: string;
  email: string;
  phone: string;
  website: string;
  dateOfIncorporation: string;
  taxId: string;
  vatNumber: string;
  companyType: string;
  natureOfBusiness: string;
}

// Each field's label and placeholder are texts keyed
// `business.companyInfo.<key>.label` / `.placeholder`. `autoComplete` lets a
// browser or password manager fill what it knows about the company.
const FIELD_DEFS: Array<{
  key: CompanyInfoField;
  type?: string;
  inputMode?: 'email' | 'tel' | 'url';
  autoComplete?: string;
}> = [
  { key: 'address', autoComplete: 'street-address' },
  { key: 'email', type: 'email', inputMode: 'email', autoComplete: 'email' },
  { key: 'phone', type: 'tel', inputMode: 'tel' },
  { key: 'website', inputMode: 'url', autoComplete: 'url' },
  // Registry facts the applicant states. Asked as THEIR answer rather than
  // filled from the register, because where the two differ that is the finding.
  { key: 'dateOfIncorporation', type: 'date' },
  { key: 'taxId', autoComplete: 'off' },
  { key: 'vatNumber', autoComplete: 'off' },
  { key: 'companyType' },
  { key: 'natureOfBusiness' },
];

/**
 * Company profile fields on the business-details step. Each field's mode comes
 * from the workflow config (off = hidden, required = blocks Continue); the
 * address is cross-checked against the official registry record server-side.
 */
export function BusinessCompanyInfoFields({
  values,
  modes,
  emailValid,
  country,
  geoCountry,
  showRegisterNote = true,
  onChange,
}: {
  values: CompanyInfoValues;
  modes: Record<CompanyInfoField, CompanyInfoMode>;
  emailValid: boolean;
  /** Seeds the phone dial code: the company's country of registration. */
  country?: string;
  /** The visitor's IP country, used only when nothing better is known. */
  geoCountry?: string | null;
  /** Whether to say the details are checked against the register's record:
   *  not when nothing came from a register (registerRecordNoteShown). */
  showRegisterNote?: boolean;
  onChange: (patch: Partial<CompanyInfoValues>) => void;
}) {
  const t = useText();
  const visible = FIELD_DEFS.filter((f) => modes[f.key] !== 'off');
  if (visible.length === 0) return null;

  return (
    // One named group, so a screen reader hears "Company details" on the way in.
    <FieldGroup
      title={t('business.companyInfo.title')}
      description={showRegisterNote ? t('business.companyInfo.description') : null}
    >
      {visible.map((f) => (
        <CompanyInfoInput
          key={f.key}
          def={f}
          required={modes[f.key] === 'required'}
          value={values[f.key]}
          emailValid={emailValid}
          country={country}
          geoCountry={geoCountry}
          onChange={onChange}
        />
      ))}
    </FieldGroup>
  );
}

/** One company field: its own component so each keeps its own blur state. */
function CompanyInfoInput({
  def: f,
  required,
  value,
  emailValid,
  country,
  geoCountry,
  onChange,
}: {
  def: (typeof FIELD_DEFS)[number];
  required: boolean;
  value: string;
  emailValid: boolean;
  country?: string;
  geoCountry?: string | null;
  onChange: (patch: Partial<CompanyInfoValues>) => void;
}) {
  const t = useText();
  const id = `company-${f.key}`;
  const placeholder = t(`business.companyInfo.${f.key}.placeholder`);
  // Emptiness holds Continue rather than showing an error; a malformed email
  // or website shows one once the person leaves the box.
  const check = useErrorAfterBlur(value !== '');
  const error =
    !check.shown || value === ''
      ? null
      : f.key === 'email' && !emailValid
        ? t('business.error.invalidEmail')
        : f.key === 'website' && !isValidWebsite(value)
          ? t('business.error.invalidWebsite')
          : null;

  return (
    <Field
      id={id}
      label={t(`business.companyInfo.${f.key}.label`)}
      optional={required ? null : t('business.optional')}
      required={required}
      error={error}
    >
      {(control) =>
        f.key === 'phone' ? (
          // The same control the phone-verification step uses: dial-code
          // picker, as-you-type national formatting, E.164 out. A business
          // number is a phone number, and a bare text box gets back a dozen
          // shapes of the same digits. It shows a number the register returned,
          // so nothing is submitted that the applicant never saw.
          <PhoneNumberInput
            inputId={control.id}
            describedBy={control['aria-describedby']}
            required={required}
            value={value}
            defaultCountry={defaultCountry(country, geoCountry)}
            geoCountry={geoCountry}
            onChange={({ e164 }) => onChange({ phone: e164 })}
          />
        ) : f.type === 'date' ? (
          // The picker, not a text box: the native date input renders
          // differently in every browser. No company is incorporated after
          // today: later days cannot be picked, and a later date already held
          // (a resumed session) shows in the error colour and holds Continue.
          <DateField
            inputId={control.id}
            describedBy={control['aria-describedby']}
            value={value || undefined}
            placeholder={placeholder}
            max={new Date()}
            invalid={isFutureIsoDate(value)}
            onChange={(next) => onChange({ [f.key]: next ?? '' })}
          />
        ) : f.key === 'companyType' ? (
          // The register country's own types when it has some (CompanyTypeField).
          <CountryCompanyTypeField
            id={control.id}
            country={country ?? ''}
            value={value}
            placeholder={placeholder}
            required={required}
            describedBy={control['aria-describedby']}
            onChange={(next) => onChange({ companyType: next })}
          />
        ) : (
          <Input
            {...control}
            type={f.type}
            inputMode={f.inputMode}
            autoComplete={f.autoComplete}
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange({ [f.key]: e.target.value })}
            onBlur={check.onBlur}
          />
        )
      }
    </Field>
  );
}
