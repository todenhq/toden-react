'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { Input } from '../components/ui/input';
import { FieldLabel } from '../components/ui/field';
import { otpCodeFrom, otpPlaceholder } from '../lib/otp-code';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '../components/ui/input-otp';
import { REGEXP_ONLY_DIGITS, REGEXP_ONLY_DIGITS_AND_CHARS } from 'input-otp';
import type { OtpInputStyle } from '../types/config';
import { useText } from '../i18n';
import { cascadeDelays } from '../lib/contact-code-screen';
import { cn } from '../lib/utils';

// The OTP code entry. Which field renders — a segmented shadcn OTP field or a
// plain text field — is chosen by the ORG in the workflow builder (config
// `inputStyle`), not by the end user. `codeLength` drives the segmented slots.
//
// `alphanumeric` (the workflow's `alphanumericCode`) takes letters as well as
// digits, upper-cased, on a text keyboard that capitalises and never corrects:
// autocorrect would rewrite a code into a word. Off, the field is digits only on
// a numeric keyboard, exactly as before.

/** The keyboard and filtering props for each alphabet. */
export function codeFieldProps(alphanumeric: boolean) {
  return alphanumeric
    ? ({
        inputMode: 'text',
        autoCapitalize: 'characters',
        autoCorrect: 'off',
        spellCheck: false,
        pattern: REGEXP_ONLY_DIGITS_AND_CHARS,
      } as const)
    : ({ inputMode: 'numeric', pattern: REGEXP_ONLY_DIGITS } as const);
}

interface ContactCodeEntryProps {
  code: string;
  onChange: (code: string) => void;
  codeLength: number;
  /** Config-driven field style ('segmented' default). */
  style: OtpInputStyle;
  disabled?: boolean;
  /** Fires with the full code when the last slot is filled (auto-submit). */
  onComplete?: (code: string) => void;
  /** Letters as well as digits (config `alphanumericCode`); off by default. */
  alphanumeric?: boolean;
  /** The words above the cells; the catalogue's field label when absent. */
  label?: string;
  /** The id of a heading that names the field (the code screen's "Enter the 6-digit code"): no label is drawn then. */
  labelledBy?: string;
  /** The cells' tint after a check. */
  tone?: 'error' | 'success' | null;
  /** Counts the wrong codes: each new one shakes the cells once. */
  shakeKey?: number;
  /** The line under the cells (the delivery status or the expiry). */
  status?: React.ReactNode;
}

export function ContactCodeEntry({
  code,
  onChange,
  codeLength,
  style,
  disabled,
  onComplete,
  alphanumeric = false,
  label,
  labelledBy,
  tone = null,
  shakeKey = 0,
  status,
}: ContactCodeEntryProps) {
  const t = useText();
  // A pasted or autofilled code fills its cells left to right (lib/contact-code-screen.ts).
  const before = useRef(code);
  const delays = useMemo(() => cascadeDelays(before.current, code, codeLength), [code, codeLength]);
  useEffect(() => {
    before.current = code;
  }, [code]);
  // A wrong code shakes the cells once: the class is put back to restart it, never the
  // field remounted, so focus and the typed state stay.
  const cells = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = cells.current;
    if (!shakeKey || !el) return;
    el.classList.remove('otp-shake');
    void el.offsetWidth;
    el.classList.add('otp-shake');
  }, [shakeKey]);
  const apply = (next: string) => {
    onChange(next);
    // A disabled field (busy, or a used-up code) never submits itself.
    if (!disabled && next.length === codeLength) onComplete?.(next);
  };
  const { pattern, ...keyboard } = codeFieldProps(alphanumeric);
  return (
    <div className="space-y-2">
      {labelledBy ? null : <FieldLabel htmlFor="contact-code">{label ?? t('contact.code.label')}</FieldLabel>}

      <div ref={cells} onAnimationEnd={(e) => e.currentTarget === e.target && e.currentTarget.classList.remove('otp-shake')}>
      {style === 'text' ? (
        <Input
          id="contact-code"
          aria-required
          aria-labelledby={labelledBy}
          {...keyboard}
          autoComplete="one-time-code"
          placeholder={otpPlaceholder(codeLength, alphanumeric)}
          className={cn(
            'text-center text-lg font-semibold tracking-[0.4em]',
            tone === 'error' && 'border-destructive text-destructive',
            tone === 'success' && 'border-[var(--verification-success,#0DA211)] text-[var(--verification-success,#0DA211)]',
          )}
          value={code}
          onChange={(e) => apply(otpCodeFrom(e.target.value, code, codeLength, alphanumeric))}
          disabled={disabled}
        />
      ) : (
        <div className="py-1">
          <InputOTP
            id="contact-code"
            aria-required
            aria-labelledby={labelledBy}
            maxLength={codeLength}
            value={code}
            {...keyboard}
            // The library's own constants: a JSX string does not process escapes,
            // so "^\\d*$" written here was a literal backslash and rejected every digit typed.
            pattern={pattern}
            pasteTransformer={(text) => otpCodeFrom(text, '', codeLength, alphanumeric)}
            onChange={(next) => onChange(alphanumeric ? next.toUpperCase() : next)}
            onComplete={disabled ? undefined : onComplete}
            disabled={disabled}
            containerClassName="w-full justify-start"
            // input-otp widens its hidden input past the boxes (calc(100% +
            // badge)) to make room for a password manager's icon. A full-width
            // field then overflows the step and shows a horizontal scroll bar;
            // a one-time code has no use for a password manager anyway.
            pushPasswordManagerStrategy="none"
          >
            {/* Equal cells from the start edge, 48px wide and 64px tall with
                large digits, 8px apart (user, 2026-12-13, as React Native): one
                grid track each, never wider than 48px, narrower only when the
                row cannot hold them all, so no cell grows past the others. */}
            <InputOTPGroup
              className="grid w-full justify-start gap-2"
              style={{ gridTemplateColumns: `repeat(${codeLength}, minmax(0, 48px))` }}
            >
              {Array.from({ length: codeLength }, (_, i) => (
                <InputOTPSlot
                  key={i}
                  index={i}
                  popDelayMs={delays[i]}
                  tone={tone}
                  data-otp-cell=""
                  className="h-16 w-full min-w-0 text-2xl font-bold"
                />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>
      )}
      </div>
      {status ? <div className="min-h-5 text-start">{status}</div> : null}
    </div>
  );
}
