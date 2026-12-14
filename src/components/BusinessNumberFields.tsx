'use client';

// The registration number and the registered name. Shared by the first screen
// of the business step (when the number IS the question: search off, refused or
// "enter the number") and by the second, where the register's answer is
// confirmed. Split from BusinessDetailsStep (200-line rule). The step's one
// label convention (user decision 2026-12-10): a required field has a plain
// label and `aria-required`, an optional one the "Optional" tag. The
// number is always required; the name when the workflow asks for it or the
// details are typed in. Mirrors the RN SDK's components/UiField.tsx and the
// Flutter SDK's widgets/ui_field.dart.
import { Input } from './ui/input';
import { Field, useErrorAfterBlur } from './ui/field';
import { useText } from '../i18n';

export function BusinessNumberFields({
  isTin,
  number,
  numberValid,
  formatError,
  tip,
  placeholder,
  name,
  showName,
  nameRequired,
  onNumber,
  onName,
}: {
  isTin: boolean;
  number: string;
  numberValid: boolean;
  /** The country's format error, shown in place of the generic one. */
  formatError: string | null;
  tip: string | null;
  placeholder: string;
  name: string;
  showName: boolean;
  nameRequired: boolean;
  onNumber: (value: string) => void;
  onName: (value: string) => void;
}) {
  const t = useText();
  // The format error waits until the person leaves the box: "RC2" is not
  // wrong, it is unfinished.
  const numberCheck = useErrorAfterBlur(number !== '');
  const numberError =
    numberCheck.shown && number !== '' && !numberValid
      ? (formatError ?? t(isTin ? 'business.details.invalidTin' : 'business.details.invalidRegistrationNumber'))
      : null;
  return (
    <>
      <Field
        id="registrationNumber"
        label={t(isTin ? 'business.details.tinLabel' : 'business.details.registrationNumberLabel')}
        required
        hint={tip}
        error={numberError}
      >
        {(control) => (
          <Input
            {...control}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder={placeholder}
            value={number}
            onChange={(e) => onNumber(e.target.value)}
            onBlur={numberCheck.onBlur}
          />
        )}
      </Field>

      {showName && (
        <Field
          id="registrationName"
          label={t('business.details.nameLabel')}
          optional={nameRequired ? null : t('business.optional')}
          required={nameRequired}
        >
          {(control) => (
            <Input
              {...control}
              autoComplete="organization"
              placeholder={t('business.details.namePlaceholder')}
              value={name}
              onChange={(e) => onName(e.target.value)}
            />
          )}
        </Field>
      )}
    </>
  );
}
