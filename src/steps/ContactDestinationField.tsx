'use client';

import React, { useRef, useState } from 'react';
import { Input } from '../components/ui/input';
import { FieldLabel } from '../components/ui/field';
import { PhoneNumberInput, type PhoneNumberInputHandle } from '../components/PhoneNumberInput';
import { TestContactsControl } from '../components/TestContactsPicker';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { useTestContacts } from '../hooks/useTestContacts';
import { testContactsControlShown, type TestContact } from '../lib/test-contacts';
import { useText } from '../i18n';
import { businessKey } from '../i18n/business-variants';

/**
 * The "where should we send it" field on the contact-verification step: a plain
 * email input, or the dial-code phone input that emits E.164 plus validity.
 *
 * Split out of ContactVerificationStep so the step itself stays inside the
 * 200-line rule once the delivery-channel picker joined it.
 *
 * In Sandbox and Development the tester's "Test data" sits at the end of the
 * label row (lib/test-contacts.ts): test numbers for the dial code chosen, or
 * test emails. A pick fills the field and never sends.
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
  onCountryChange,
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
  /** The dial code's country (ISO alpha-2), as the field opens and on every change: the channels can differ by country. */
  onCountryChange?: (country: string) => void;
}) {
  const t = useText();
  const config = useVerificationConfig();
  const channel = isEmail ? 'email' : 'phone';
  // The phone field reports its dial code, first as it opens: test numbers are listed per country.
  const [dialCountry, setDialCountry] = useState<string | null>(null);
  const testContacts = useTestContacts(channel, dialCountry);
  const showTestData = testContactsControlShown({
    environment: config.serverConfig.environment,
    previewMode: config.previewMode,
    testContacts,
  });
  const emailField = useRef<HTMLInputElement>(null);
  const phoneField = useRef<PhoneNumberInputHandle>(null);
  // The phone handle stands in for its input as the place focus returns to.
  const phoneFocus = useRef<{ focus: (options?: FocusOptions) => void }>({ focus: () => phoneField.current?.focus() });
  const fill = (row: TestContact) => {
    if (isEmail) return onEmailChange(row.value);
    phoneField.current?.fill(row.value, row.country);
    // Core's own test number: sendable as it stands, whatever the local rules make of it.
    onPhoneChange({ e164: row.value, isValid: true });
  };
  const testData = showTestData ? (
    <TestContactsControl
      channel={channel}
      testContacts={testContacts}
      value={isEmail ? email : phoneValue}
      field={(isEmail ? emailField : phoneFocus) as React.RefObject<HTMLElement | null>}
      onFill={fill}
    />
  ) : null;
  if (isEmail) {
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="contact-destination">{t(businessKey('contact.email.label', scopedBusiness))}</FieldLabel>
          {testData}
        </div>
        <Input
          ref={emailField}
          id="contact-destination"
          aria-required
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
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor="contact-destination">{t(businessKey('contact.phone.label', scopedBusiness))}</FieldLabel>
        {testData}
      </div>
      <PhoneNumberInput
        handleRef={phoneField}
        onCountryChange={(iso) => {
          setDialCountry(iso);
          onCountryChange?.(iso);
        }}
        inputId="contact-destination"
        required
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
