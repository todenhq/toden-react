'use client';

import React from 'react';
import { Input } from './ui/input';
import { Field, useErrorAfterBlur } from './ui/field';
import { useText } from '../i18n';

interface BusinessContactEmailFieldProps {
  value: string;
  /** Format validity (empty counts as valid — the field is optional). */
  valid: boolean;
  onChange: (value: string) => void;
}

/**
 * Optional contact-email input for key-people (owner) verification invites —
 * rendered on the business-details step when the workflow's `keyPeople` config
 * emails full-KYC invite links (see `keyPeopleNeedsContactEmail`). Extracted so
 * the step file stays within the 200-line rule.
 */
export function BusinessContactEmailField({ value, valid, onChange }: BusinessContactEmailFieldProps) {
  const t = useText();
  const check = useErrorAfterBlur(value !== '');
  return (
    <Field
      id="contactEmail"
      label={t('business.contactEmail.label')}
      optional={t('business.optional')}
      hint={t('business.contactEmail.hint')}
      error={check.shown && value !== '' && !valid ? t('business.error.invalidEmail') : null}
    >
      {(control) => (
        <Input
          {...control}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder={t('business.contactEmail.placeholder')}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={check.onBlur}
        />
      )}
    </Field>
  );
}
