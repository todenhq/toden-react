// ---------------------------------------------------------------------------
// The bank account step: the person picks the country of the account, their
// bank and their account number, and the server asks the bank whether the
// account is held in the name their identity check (or, on a business flow,
// the company register) established. Mirrors the React Native SDK's
// config/bankAccount.ts.
//
// The workflow decides (its `bankAccount` block; absent or `enabled: false`
// means no step). The server serves the block only while the feature is on
// for the organisation, and re-checks everything at submit: this module only
// decides whether to show the step and catches what a person can fix first.
//
//   - the account may be in any country the workflow offers (NG, KE, ZA by
//     default), whatever the ID's or registry's country. The line is priced at
//     the account's country. On a multi-ID flow the step comes once, after
//     every ID, and the server checks the account against every ID that passed.
//   - what each country asks for (the account number, and in South Africa the
//     account type and the holder's ID or registration number) is served by
//     the server with the bank list, and the screen draws it from that
// ---------------------------------------------------------------------------

import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

export const BANK_ACCOUNT_COUNTRIES = ['NG', 'KE', 'ZA'] as const;
export type BankAccountCountry = (typeof BANK_ACCOUNT_COUNTRIES)[number];

/** The workflow's `bankAccount` block, as the server serves it. */
export interface WorkflowBankAccountConfig {
  enabled?: boolean;
  /** Absent means required: the person cannot continue without an account. */
  required?: boolean;
  /** The countries offered; absent means all three. */
  countries?: BankAccountCountry[];
  closeMatch?: 'approve' | 'review';
  noMatch?: 'review' | 'decline';
}

/** One bank the person can pick, with the code the submission sends. */
export interface Bank {
  code: string;
  name: string;
  /** A public URL of the bank's logo, or null (and absent from older servers) when there is none: a bank icon is drawn instead. */
  logo?: string | null;
  /** The colour the logo is known by (`#rrggbb`), for the ring around it; null or absent where there is none. */
  logoColor?: string | null;
}


/** Whose account it is: the request names the holder so the server answers with that holder's fields. */
export type BankAccountHolder = 'person' | 'business';

/** The keys a bank account field can carry, as the server names them. Add-only. */
export type BankAccountFieldKey = 'accountNumber' | 'accountType' | 'idNumber' | 'registrationNumber';

/** One field the country (and holder) needs, served with the bank list by GET /bank-account/banks. */
export interface BankAccountField {
  key: BankAccountFieldKey;
  label: string;
  kind: 'digits' | 'text' | 'select';
  minLength?: number;
  maxLength?: number;
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
  hint?: string;
}

/** What the person entered: the picked country, the bank, and each shown field's value by key. */
export interface BankAccountEntry {
  country: BankAccountCountry;
  bankCode: string;
  bankName: string;
  values: Partial<Record<BankAccountFieldKey, string>>;
}

/**
 * Real banks the builder preview shows, which has no server to ask: a few of
 * each country's own list (the server serves the full list in every
 * environment, Sandbox included).
 */
export const PREVIEW_BANKS: Readonly<Record<BankAccountCountry, readonly Bank[]>> = {
  NG: [
    { code: '044', name: 'Access Bank' },
    { code: '070', name: 'Fidelity Bank' },
    { code: '011', name: 'First Bank of Nigeria' },
    { code: '058', name: 'Guaranty Trust Bank' },
    { code: '50211', name: 'Kuda Bank' },
    { code: '50515', name: 'Moniepoint MFB' },
    { code: '999992', name: 'OPay Digital Services Limited (OPay)' },
    { code: '221', name: 'Stanbic IBTC Bank' },
    { code: '033', name: 'United Bank For Africa' },
    { code: '035', name: 'Wema Bank' },
    { code: '057', name: 'Zenith Bank' },
  ],
  KE: [
    { code: '3', name: 'Absa Bank' },
    { code: '8', name: 'Co-operative Bank' },
    { code: '34', name: 'Equity Bank' },
    { code: '35', name: 'Family Bank' },
    { code: '1', name: 'KCB' },
    { code: '6', name: 'NCBA' },
    { code: '18', name: 'Stanbic Bank' },
    { code: '2', name: 'Standard Chartered Bank' },
  ],
  ZA: [
    { code: '632005', name: 'Absa Bank' },
    { code: '430000', name: 'African Bank' },
    { code: '888000', name: 'Bank Zero' },
    { code: '470010', name: 'Capitec Bank' },
    { code: '679000', name: 'Discovery Bank' },
    { code: '250655', name: 'First National Bank (FNB)' },
    { code: '580105', name: 'Investec Bank' },
    { code: '198765', name: 'Nedbank' },
    { code: '051001', name: 'Standard Bank' },
    { code: '678910', name: 'TymeBank' },
  ],
};

/** Asked when a server answers without fields (one older than them): the account number, which every country needs. */
export function fallbackBankAccountFields(t: TextFn = defaultText): readonly BankAccountField[] {
  return [{ key: 'accountNumber', label: t('bankAccount.field.accountNumber'), kind: 'digits' }];
}

/** Whether a value is one of the countries a bank account can be checked in. */
export function isBankAccountCountry(value: unknown): value is BankAccountCountry {
  return typeof value === 'string' && (BANK_ACCOUNT_COUNTRIES as readonly string[]).includes(value);
}

/** The step as the workflow configures it. */
export interface BankAccountStep {
  required: boolean;
  /** The countries the account may be in, in the workflow's order. */
  countries: BankAccountCountry[];
}

/**
 * The step for this flow: whether it is required and the countries offered,
 * or null when there is none (no block, or switched off). A multi-ID flow has
 * it too, once, after every ID.
 */
export function bankAccountStepFor(block: WorkflowBankAccountConfig | undefined): BankAccountStep | null {
  if (!block || block.enabled !== true) return null;
  const listed = (block.countries ?? []).filter(isBankAccountCountry);
  return { required: block.required !== false, countries: listed.length > 0 ? listed : [...BANK_ACCOUNT_COUNTRIES] };
}

/** The country the step opens on: the ID's (or registry's) when it is offered, else the first offered. */
export function defaultBankAccountCountry(countries: readonly BankAccountCountry[], home: string | null | undefined): BankAccountCountry {
  return countries.find((c) => c === home) ?? countries[0]!;
}

/** The config slice the step's navigation reads (house rule: fragments, never the whole props type). */
export interface BankAccountNavConfig {
  bankAccount?: WorkflowBankAccountConfig;
}

/** Whether the flow walks the step, on a person's flow and a business's alike. */
export function hasBankAccountStep(config: BankAccountNavConfig): boolean {
  return bankAccountStepFor(config.bankAccount) !== null;
}

/** A digits value as the server reads it: spaces and dashes removed. */
export function cleanAccountNumber(value: string): string {
  return value.replace(/[\s-]/g, '');
}

/** The IDs a person's flow has captured: the picked one, and on a multi-ID flow every committed one. */
export interface PersonIds {
  selectedIdType?: string | null;
  multiIdSlots?: ReadonlyArray<{ idType: string }>;
}

/** PURE. Their ID types (the picked one is cleared once a multi-ID flow commits its last). */
export function personIdTypes(ids: PersonIds): string[] {
  const picked = ids.selectedIdType ? [ids.selectedIdType] : [];
  return [...picked, ...(ids.multiIdSlots ?? []).map((slot) => slot.idType)];
}

/**
 * The fields the screen shows: the server's, less the one it already holds.
 * A person whose ID is South African has their verified ID number used (on a
 * multi-ID flow, any of their IDs), and a business registered in South Africa
 * its registration number.
 */
export function shownBankAccountFields(
  fields: readonly BankAccountField[],
  holder: BankAccountHolder,
  homeCountry: string | null | undefined,
  /** A person's IDs: only the South African national ID carries the 13-digit number the banks check (a passport's number is not it). */
  ids: PersonIds = {},
): BankAccountField[] {
  const southAfricanId = personIdTypes(ids).includes('national-id');
  return fields.filter((f) => {
    if (f.key === 'idNumber') return !(holder === 'person' && homeCountry === 'ZA' && southAfricanId);
    if (f.key === 'registrationNumber') return !(holder === 'business' && homeCountry === 'ZA');
    return true;
  });
}

/** PURE. A length rule in words: "13 digits", "6 to 16 digits", "2 to 40 characters". */
function lengthWords(field: BankAccountField, unit: string, t: TextFn): string {
  const { minLength: min, maxLength: max } = field;
  if (min !== undefined && max !== undefined) {
    return min === max ? t('bankAccount.length.exact', { count: min, unit }) : t('bankAccount.length.range', { min, max, unit });
  }
  if (min !== undefined) return t('bankAccount.length.atLeast', { min, unit });
  if (max !== undefined) return t('bankAccount.length.atMost', { max, unit });
  return '';
}

/** PURE. A label inside a sentence: "Account number" reads "account number", "South African ID number" keeps its capitals. As the RN and Flutter SDKs word it. */
function inSentence(label: string): string {
  return /\s[A-Z]/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);
}

/** PURE. The field named in a sentence: "the account number". */
function theField(field: BankAccountField, t: TextFn): string {
  return t('bankAccount.field.the', { field: inSentence(field.label) });
}

/** PURE. What a choice field says while nothing is chosen, when the server gives no placeholder: "Choose the account type". */
export function bankAccountChoosePlaceholder(field: BankAccountField, t: TextFn = defaultText): string {
  return field.placeholder ?? t('bankAccount.field.choose', { field: theField(field, t) });
}

/** PURE. What is wrong with one field's value, in words the person can act on; null when it can be sent. Every shown field is required. */
export function bankAccountFieldError(field: BankAccountField, raw: string | undefined, t: TextFn = defaultText): string | null {
  const value = (raw ?? '').trim();
  if (field.kind === 'select') {
    if (field.options?.some((o) => o.value === value)) return null;
    return t('bankAccount.error.choose', { field: theField(field, t) });
  }
  const isDigits = field.kind === 'digits';
  const checked = isDigits ? cleanAccountNumber(value) : value;
  const words = lengthWords(field, t(isDigits ? 'bankAccount.unit.digits' : 'bankAccount.unit.characters'), t);
  const enter = words
    ? t('bankAccount.error.enterLength', { field: theField(field, t), length: words })
    : t('bankAccount.error.enter', { field: theField(field, t) });
  if (!checked || (isDigits && !/^\d+$/.test(checked))) return enter;
  if (field.minLength !== undefined && checked.length < field.minLength) return enter;
  if (field.maxLength !== undefined && checked.length > field.maxLength) return enter;
  return null;
}

/** PURE. Each shown field's problem, by key; empty when the entry can be sent. */
export function validateBankAccountFields(
  fields: readonly BankAccountField[],
  values: Partial<Record<BankAccountFieldKey, string>>,
  t: TextFn = defaultText,
): Partial<Record<BankAccountFieldKey, string>> {
  const errors: Partial<Record<BankAccountFieldKey, string>> = {};
  for (const field of fields) {
    const error = bankAccountFieldError(field, values[field.key], t);
    if (error) errors[field.key] = error;
  }
  return errors;
}

export interface BankAccountPayload {
  country: BankAccountCountry;
  bankCode: string;
  accountNumber: string;
  accountType?: string;
  idNumber?: string;
  registrationNumber?: string;
}

/** The `/verify` block for an entry: the picked country, the bank, the cleaned number and the other fields it carries. */
export function bankAccountPayload(entry: BankAccountEntry): BankAccountPayload {
  const v = entry.values;
  const text = (key: BankAccountFieldKey) => (v[key]?.trim() ? { [key]: v[key]!.trim() } : {});
  return {
    country: entry.country,
    bankCode: entry.bankCode,
    accountNumber: cleanAccountNumber(v.accountNumber ?? ''),
    ...text('accountType'),
    ...(v.idNumber?.trim() ? { idNumber: cleanAccountNumber(v.idNumber) } : {}),
    ...text('registrationNumber'),
  };
}

/**
 * The submission's bank account block, or nothing when the flow has no step,
 * the person skipped it (an optional step), or the picked country is not one
 * the workflow offers.
 */
export function bankAccountSubmission(
  block: WorkflowBankAccountConfig | undefined,
  entry: BankAccountEntry | null,
): { bankAccount?: BankAccountPayload } {
  const step = bankAccountStepFor(block);
  if (!entry || !step || !step.countries.includes(entry.country)) return {};
  return { bankAccount: bankAccountPayload(entry) };
}
