'use client';

import React from 'react';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { PhoneNumberInput } from '../components/PhoneNumberInput';
import { useText } from '../i18n';
import { businessKey } from '../i18n/business-variants';

/**
 * The "where should we send it" field on the contact-verification step: a plain
 * email input, or the dial-code phone input that emits E.164 plus validity.
 *
 * Split out of ContactVerificationStep so the step itself stays inside the
 * 200-line rule once the delivery-channel picker joined it.
 */
export function ContactDestinationField({
  isEmail,
  email,
  onEmailChange,
  onPhoneChange,
  phoneValue,
  defaultCountry,
  geoCountry,
  disabled,
  scopedBusiness,
  countries,
}: {
  isEmail: boolean;
  email: string;
  onEmailChange: (value: string) => void;
  onPhoneChange: (value: { e164: string; isValid: boolean }) => void;
  /** The number the field opens on (E.164), e.g. the one the organisation passed. Read once. */
  phoneValue?: string;
  defaultCountry?: string;
  /** The visitor's IP country, pinned and tagged at the top of the picker. */
  geoCountry?: string | null;
  disabled?: boolean;
  /** A scoped business workflow: the field asks for the company's contact. */
  scopedBusiness?: boolean;
  /** The dial-code countries the workflow offers; absent = all. */
  countries?: readonly string[];
}) {
  const t = useText();
  if (isEmail) {
    return (
      <div className="space-y-2">
        <Label htmlFor="contact-destination">{t(businessKey('contact.email.label', scopedBusiness))}</Label>
        <Input
          id="contact-destination"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder={t('contact.email.placeholder')}
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          disabled={disabled}
        />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Label>{t(businessKey('contact.phone.label', scopedBusiness))}</Label>
      <PhoneNumberInput
        value={phoneValue}
        defaultCountry={defaultCountry}
        geoCountry={geoCountry}
        disabled={disabled}
        countries={countries}
        onChange={onPhoneChange}
      />
    </div>
  );
}
