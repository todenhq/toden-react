'use client';

import React from 'react';
import { Input } from '../components/ui/input';
import { FieldLabel } from '../components/ui/field';
import { useText } from '../i18n';

/**
 * The key-person email field. Required exactly when this person is sent a
 * verification link (the workflow's requireEmail roles); a company has no
 * inbox and is never asked. Required: a plain label and aria-required;
 * otherwise the "Optional" tag (one convention on every field, user decision
 * 2026-12-11), with what a person's address is for under the box.
 */
export function KeyPersonEmailField({
  value,
  corp,
  needsEmail,
  invalid,
  onChange,
}: {
  value: string;
  corp: boolean;
  needsEmail: boolean;
  invalid: boolean;
  onChange: (email: string) => void;
}) {
  const t = useText();
  return (
    <div className="space-y-2.5">
      <FieldLabel htmlFor="kp-sheet-email" optional={needsEmail ? null : t('business.optional')}>
        {t('keyPeople.form.email.label')}
      </FieldLabel>
      <Input
        id="kp-sheet-email"
        aria-required={needsEmail || undefined}
        type="email"
        placeholder={t('keyPeople.form.email.placeholder')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={invalid ? 'border-destructive' : ''}
      />
      {invalid && <p className="text-sm text-destructive">{t('keyPeople.form.email.invalid')}</p>}
      {needsEmail && value.trim() === '' && (
        <p className="text-xs text-muted-foreground">{t('keyPeople.form.email.requiredHint')}</p>
      )}
      {!needsEmail && !corp && !invalid && (
        <p className="text-xs text-muted-foreground">{t('keyPeople.form.email.hintPerson')}</p>
      )}
    </div>
  );
}
