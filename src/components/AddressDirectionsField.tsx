'use client';

import React from 'react';
import { useText } from '../i18n';
import { OptionalTag } from './ui/field';

// The free-text directions field of the address details sheet. This file
// used to carry the typed building-name + house-number pair too, which the
// OkHi-style edit-details sheet retired on 2026-08-31 in favour of per-field
// rows; that export had no importers left and went with the rename.

interface AddressDirectionsFieldProps {
  isBusiness?: boolean;
  required: boolean;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

/** The free-text directions field. Required: a plain label and aria-required;
 *  optional: the "Optional" tag (user decision 2026-12-11), never a suffix. */
export function AddressDirectionsField({
  isBusiness,
  required,
  value,
  disabled,
  onChange,
}: AddressDirectionsFieldProps) {
  const t = useText();
  const labelKey = isBusiness ? 'address.details.directions.business' : 'address.details.directions';
  return (
    <div className="flex flex-col gap-2.5">
      <label htmlFor="address-directions" className="flex flex-wrap items-center text-sm font-semibold">
        {t(labelKey)}
        {required ? null : <OptionalTag>{t('business.optional')}</OptionalTag>}
      </label>
      <textarea
        id="address-directions"
        aria-required={required || undefined}
        rows={3}
        maxLength={500}
        placeholder={t('address.details.directions.placeholder')}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="resize-none rounded-xl border border-input bg-background px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      />
    </div>
  );
}
