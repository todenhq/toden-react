import type { AnyIdType, AnyCountry } from '../types/config';
import { documentName } from '../lib/document-names';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

export interface ValidationResult {
  valid: boolean;
  message?: string;
}

const DIGITS_ONLY = /^\d+$/;

type Check = (value: string, t: TextFn) => ValidationResult;

function digitsExact(value: string, count: number, label: string, t: TextFn): ValidationResult {
  const name = documentName(label, t);
  if (!DIGITS_ONLY.test(value)) {
    return { valid: false, message: t('selectDocument.validation.digitsOnly', { label: name }) };
  }
  if (value.length !== count) {
    return { valid: false, message: t('selectDocument.validation.digitsExact', { label: name, count }) };
  }
  return { valid: true };
}

function matchesPattern(value: string, pattern: RegExp, label: string, example: string, t: TextFn): ValidationResult {
  if (!pattern.test(value)) {
    return { valid: false, message: t('selectDocument.validation.format', { label: documentName(label, t), example }) };
  }
  return { valid: true };
}

// A Nigerian mobile number, typed as 0803…, +234 803… or 803…. The server
// brings it to the 11-digit local form (kyc-core lib/id-number-format/rules.ts);
// this accepts exactly what that rule accepts.
export function normaliseNgPhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (/^234[789]\d{9}$/.test(digits)) return `0${digits.slice(3)}`;
  if (/^[789]\d{9}$/.test(digits)) return `0${digits}`;
  return digits;
}

function ngPhone(value: string, t: TextFn): ValidationResult {
  if (/[A-Za-z]/.test(value)) return { valid: false, message: t('selectDocument.validation.phoneDigitsOnly') };
  return /^0[789]\d{9}$/.test(normaliseNgPhone(value))
    ? { valid: true }
    : { valid: false, message: t('selectDocument.validation.ngPhone') };
}

// ---------------------------------------------------------------------------
// Per-ID-type validators
// ---------------------------------------------------------------------------

const validators: Record<string, Check> = {
  // Nigeria
  bvn: (v, t) => digitsExact(v, 11, 'BVN', t),
  'bvn-premium': (v, t) => digitsExact(v, 11, 'BVN', t),
  // Tax ID lookups are keyed off the person's NIN — the typed number is a NIN.
  'tax-id': (v, t) => digitsExact(v, 11, 'NIN', t),
  nin: (v, t) => digitsExact(v, 11, 'NIN', t),
  'phone-number': ngPhone,
  'nin-phone': ngPhone,
  vnin: (v, t) => {
    if (v.length !== 16) {
      return { valid: false, message: t('selectDocument.validation.vninLength') };
    }
    return { valid: true };
  },
  'ng-passport': (v, t) => matchesPattern(v, /^[A-Z]\d{8}$/, 'Passport', 'A12345678', t),
  'ng-drivers-license': (v, t) => matchesPattern(v, /^[A-Z]{3}\d{5,12}$/, "Driver's Licence", 'ABC12345', t),
  pvc: (v, t) => digitsExact(v, 19, "Voter's Card (PVC)", t),

  // Ghana
  'ghana-card': (v, t) => matchesPattern(v, /^GHA-\d{9}-\d$/, 'Ghana Card', 'GHA-123456789-0', t),
  'gh-voters': (v, t) => digitsExact(v, 10, "Voter's Card", t),
  ssnit: (v, t) => digitsExact(v, 13, 'SSNIT', t),
  'gh-passport': (v, t) => matchesPattern(v, /^[A-Z]\d{7}$/, 'Passport', 'A1234567', t),

  // Kenya
  'ke-national-id': (v, t) => digitsExact(v, 8, 'National ID', t),

  // South Africa
  'za-national-id': (v, t) => digitsExact(v, 13, 'National ID', t),
};

function resolveKey(country: AnyCountry, idType: AnyIdType): string {
  // Some ID types share a name across countries (passport, drivers-license, national-id, voters).
  // We prefix with country code for those that need country-specific validation.
  const needsPrefix: Record<string, Set<string>> = {
    passport: new Set(['NG', 'GH']),
    'drivers-license': new Set(['NG']),
    'national-id': new Set(['KE', 'ZA']),
    voters: new Set(['GH']),
  };

  const prefixSet = needsPrefix[idType];
  if (prefixSet?.has(country)) {
    return `${country.toLowerCase()}-${idType}`;
  }

  return idType;
}

// Country/idType accept any ISO-2 / server-defined key (Global Documents) —
// pairs without a curated validator fall through to the non-empty check below.
export function validateIdNumber(
  country: AnyCountry,
  idType: AnyIdType,
  value: string,
  t: TextFn = defaultText,
): ValidationResult {
  const trimmed = value.trim();

  if (!trimmed) {
    return { valid: false, message: t('selectDocument.validation.required') };
  }

  const key = resolveKey(country, idType);
  const validator = validators[key];

  if (!validator) {
    // No specific validator — accept non-empty input
    return { valid: true };
  }

  return validator(trimmed, t);
}

export function maskIdNumber(idNumber: string): string {
  if (idNumber.length <= 7) return idNumber;
  const first4 = idNumber.slice(0, 4);
  const last3 = idNumber.slice(-3);
  const masked = '*'.repeat(idNumber.length - 7);
  return `${first4}${masked}${last3}`;
}
