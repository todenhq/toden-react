'use client';

import React, { useEffect, useState } from 'react';
import { CountrySummarySelect, type CountrySummaryCopy } from '../components/CountrySummarySelect';
import { StepHeader } from '../components/StepHeader';
import { BankLogo } from '../components/BankLogo';
import { UiSelect } from '../components/UiSelect';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { FieldLabel } from '../components/ui/field';
import { useVerificationContext } from '../context/VerificationContext';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { useText } from '../i18n';
import type { TextFn } from '../i18n/types';
import { isBusinessFlow } from '../lib/business';
import { nextBusinessStep, prevBusinessStep } from '../lib/business-application';
import {
  bankAccountChoosePlaceholder, bankAccountStepFor, defaultBankAccountCountry, isBankAccountCountry, fallbackBankAccountFields, PREVIEW_BANKS, shownBankAccountFields, validateBankAccountFields,
  type Bank, type BankAccountCountry, type BankAccountField, type BankAccountFieldKey, type BankAccountHolder,
} from '../lib/bank-account';
import { bankAccountBackStep } from '../lib/bank-account-nav';
import { backToStepAction } from '../lib/capture-back';
import { stepAfterBankAccount } from '../lib/post-capture';

/**
 * The bank account step (lib/bank-account.ts): the person picks the country
 * of the account (among the workflow's), their bank, and fills the fields the
 * server says that country needs from this holder (the account number, and in
 * South Africa the account type and the holder's ID or registration number);
 * the server asks the bank whether the account is held in the verified name (a
 * business's registered name on a KYB flow). Mirrors the React Native SDK's
 * BankAccountStep. Its copy is the catalogue's `bankAccount` group.
 */

/** The country row's words. */
function countryCopy(t: TextFn): CountrySummaryCopy {
  return {
    placeholder: t('bankAccount.country.placeholder'),
    change: t('bankAccount.country.change'),
    choose: t('bankAccount.country.choose'),
    search: t('bankAccount.country.search'),
    noMatches: t('bankAccount.country.noMatches'),
    selected: t('bankAccount.country.selected'),
    yourLocation: t('bankAccount.country.yourLocation'),
  };
}

type Values = Partial<Record<BankAccountFieldKey, string>>;

/** The banks and fields for a country: null while loading; in the preview, real banks it carries when the list cannot be read. */
function useBankList(country: string | null, holder: BankAccountHolder, preview: boolean) {
  const config = useVerificationConfig();
  const [list, setList] = useState<{ banks: Bank[]; fields: BankAccountField[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setList(null);
    setFailed(false);
    if (!country) return undefined;
    config.api
      .bankAccountBanks(country, holder)
      .then((r) => {
        if (!cancelled) setList({ banks: r.banks ?? [], fields: r.fields ?? [] });
      })
      .catch(() => {
        if (cancelled) return;
        // The builder preview never fails on a list it cannot fetch: it shows real banks it carries.
        if (preview) setList({ banks: isBankAccountCountry(country) ? [...PREVIEW_BANKS[country]] : [], fields: [] });
        else {
          setList({ banks: [], fields: [] });
          setFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [config.api, country, holder, preview, attempt]);
  return { list, failed, retry: () => setAttempt((n) => n + 1) };
}

/** One served field: a text box for digits and text, the SDK's select for a choice.
 *  Every one is required: a plain label and aria-required, no asterisk. */
function BankField({ field, value, error, onChange }: { field: BankAccountField; value: string; error?: string; onChange: (v: string) => void }) {
  const t = useText();
  const id = `bank-account-${field.key}`;
  return (
    <div className="space-y-2.5">
      <FieldLabel htmlFor={id}>{field.label}</FieldLabel>
      {field.kind === 'select' ? (
        <UiSelect
          id={id}
          aria-required
          value={value || undefined}
          placeholder={bankAccountChoosePlaceholder(field, t)}
          title={field.label}
          options={field.options ?? []}
          onChange={onChange}
        />
      ) : (
        <Input
          id={id}
          aria-required
          inputMode={field.kind === 'digits' ? 'numeric' : 'text'}
          autoComplete="off"
          // Room for the spaces and dashes people type, which are removed before sending.
          maxLength={field.maxLength !== undefined ? field.maxLength + (field.kind === 'digits' ? 6 : 0) : undefined}
          placeholder={field.placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={error ? 'border-destructive' : ''}
        />
      )}
      {error ? <p className="text-sm text-destructive">{error}</p> : field.hint ? <p className="text-xs text-muted-foreground">{field.hint}</p> : null}
    </div>
  );
}

export function BankAccountStep() {
  const { state, dispatch } = useVerificationContext();
  const config = useVerificationConfig();
  const t = useText();
  const business = isBusinessFlow(config);
  const holder: BankAccountHolder = business ? 'business' : 'person';
  const preview = config.previewMode === true;
  const step = bankAccountStepFor(config.bankAccount);
  const saved = state.bankAccount;
  // The ID's (or registry's) country: where the step opens, and which verified number the server already holds.
  // The ID the person picked (its country), or the business's registry country.
  const home = business ? state.business.country ?? config.business?.country ?? null : state.selectedCountry ?? config.country ?? null;
  const [country, setCountry] = useState<BankAccountCountry | null>(
    step ? (saved && step.countries.includes(saved.country) ? saved.country : defaultBankAccountCountry(step.countries, home)) : null,
  );
  const { list, failed, retry } = useBankList(country, holder, preview);
  const [bankCode, setBankCode] = useState(saved && saved.country === country ? saved.bankCode : '');
  const [values, setValues] = useState<Values>(saved && saved.country === country ? saved.values : {});
  const [errors, setErrors] = useState<Values & { bank?: string }>({});

  /** Where the flow goes after this step. */
  const goNext = () => {
    const next = business ? nextBusinessStep('bank-account', config) : stepAfterBankAccount(config);
    if (next === 'submitted') dispatch({ type: 'SUBMIT_VERIFICATION' });
    else dispatch({ type: 'SET_STEP', payload: next });
  };

  if (!step || !country) return null;
  const served = list === null ? [] : list.fields.length > 0 ? list.fields : fallbackBankAccountFields(t);
  const fields = shownBankAccountFields(served, holder, home, state);

  /** A new country: its own banks and fields, so everything picked for the last one goes. */
  const pickCountry = (code: string) => {
    if (code === country || !step.countries.includes(code as BankAccountCountry)) return;
    setCountry(code as BankAccountCountry);
    setBankCode('');
    setValues({});
    setErrors({});
  };

  const setValue = (key: BankAccountFieldKey, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleBack = () => {
    dispatch(
      business
        ? { type: 'SET_STEP', payload: prevBusinessStep('bank-account', config) }
        : backToStepAction(bankAccountBackStep(config, state), config, state),
    );
  };

  // Checked as they type, as the ID number is (IdInputStep): a field with
  // something in it shows its problem at once, so 16 digits for a 10-digit
  // account is said before Continue rather than after it (2026-12-01).
  const liveErrors: Values = validateBankAccountFields(fields, values, t);
  const fieldError = (key: BankAccountFieldKey): string | undefined =>
    errors[key] ?? (values[key] ? liveErrors[key] : undefined);
  const ready = list !== null && Boolean(bankCode) && Object.keys(liveErrors).length === 0;

  const handleContinue = () => {
    const found: Values & { bank?: string } = validateBankAccountFields(fields, values, t);
    if (!bankCode) found.bank = t('bankAccount.error.chooseBank');
    setErrors(found);
    if (Object.keys(found).length > 0 || !list) return;
    // Only what the screen showed is kept: a hidden field's value never rides.
    const shown = Object.fromEntries(fields.map((f) => [f.key, values[f.key] ?? ''])) as Values;
    const bankName = list.banks.find((b) => b.code === bankCode)?.name ?? '';
    dispatch({ type: 'SET_BANK_ACCOUNT', payload: { country, bankCode, bankName, values: shown } });
    goNext();
  };

  const handleSkip = () => {
    dispatch({ type: 'SET_BANK_ACCOUNT', payload: null });
    goNext();
  };

  const isSandbox = preview || config.serverConfig?.environment === 'SANDBOX';

  return (
    <div className="space-y-5 animate-slide-up">
      <StepHeader
        title={t(business ? 'bankAccount.title.business' : 'bankAccount.title')}
        description={t(business ? 'bankAccount.description.business' : 'bankAccount.description')}
        onBack={handleBack}
      />

      <div className="space-y-4">
        <CountrySummarySelect
          countries={step.countries}
          value={country}
          onPick={pickCountry}
          label={t('bankAccount.countryLabel')}
          copy={countryCopy(t)}
        />

        {failed && (
          <div className="space-y-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3">
            <p className="text-sm text-destructive">{t('bankAccount.error.load')}</p>
            <Button variant="outline" onClick={retry} className="w-full">{t('bankAccount.error.retry')}</Button>
          </div>
        )}

        <div className="space-y-2.5">
          <FieldLabel htmlFor="bank-account-bank">{t('bankAccount.bankLabel')}</FieldLabel>
          <UiSelect
            id="bank-account-bank"
            aria-required
            value={bankCode || undefined}
            placeholder={t(list === null ? 'bankAccount.bank.loading' : 'bankAccount.bank.placeholder')}
            title={t('bankAccount.bankSheetTitle')}
            searchable
            enabled={list !== null && list.banks.length > 0}
            options={(list?.banks ?? []).map((b) => ({
              value: b.code,
              label: b.name,
              icon: <BankLogo key={b.code} logo={b.logo} color={b.logoColor} />,
              selectedIcon: <BankLogo key={b.code} logo={b.logo} color={b.logoColor} size="sm" />,
            }))}
            onChange={(code) => {
              setBankCode(code);
              setErrors((prev) => ({ ...prev, bank: undefined }));
            }}
          />
          {errors.bank && <p className="text-sm text-destructive">{errors.bank}</p>}
        </div>

        {fields.map((field) => (
          <BankField
            key={`${country}-${field.key}`}
            field={field}
            value={values[field.key] ?? ''}
            error={fieldError(field.key)}
            onChange={(v) => setValue(field.key, v)}
          />
        ))}

        <p className="text-sm text-muted-foreground">{t(business ? 'bankAccount.note.business' : 'bankAccount.note')}</p>

        {isSandbox && (
          <p className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">{t('bankAccount.sandbox')}</p>
        )}
      </div>

      <div className="space-y-2">
        <Button onClick={handleContinue} disabled={!ready} className="w-full h-12 rounded-xl text-base font-medium">
          {t('common.continue')}
        </Button>
        {!step.required && (
          <Button variant="ghost" onClick={handleSkip} className="w-full">
            {t('bankAccount.skip')}
          </Button>
        )}
      </div>
    </div>
  );
}
