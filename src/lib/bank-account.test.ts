import { describe, expect, it } from 'vitest';

import {
  bankAccountPayload, bankAccountStepFor, bankAccountSubmission, cleanAccountNumber, defaultBankAccountCountry, hasBankAccountStep,
  personIdTypes, shownBankAccountFields, validateBankAccountFields,
} from './bank-account';
import { previewBankAccountFields } from '../services/preview-bank-fields';
import { nextBusinessStep, prevBusinessStep } from './business-application';
import { stepAfterAddress, stepAfterBankAccount, stepAfterCapture, stepAfterProofOfAddress } from './post-capture';
import { buildStepOrder, getStepPosition, type StepOrderOptions } from './step-order';
import { recoveryStepFor } from './submit-recovery';

// The bank account step. Shown whenever the workflow asks, whatever the ID's or
// registry's country: the applicant picks the account's country among the
// workflow's. On a multi-ID flow too, once, after every ID. After the address
// steps, before the questionnaire. Mirrors the React Native SDK's bankAccount.test.ts.

const individual = (over: Partial<StepOrderOptions> = {}): StepOrderOptions => ({
  isBusiness: false, hasDocCapture: true, hasLiveness: true, hasCountrySelect: false, hasEmailVerification: false,
  hasPhoneVerification: false, hasPoa: false, hasSupportingDocuments: false, hasAddressCollection: false,
  hasQuestionnaire: true, ...over,
});

describe('whether the flow has the step', () => {
  it('follows the workflow, with the countries it offers, required unless it says not', () => {
    expect(bankAccountStepFor({ enabled: true })).toEqual({ required: true, countries: ['NG', 'KE', 'ZA'] });
    expect(bankAccountStepFor({ enabled: true, required: false, countries: ['ZA', 'KE'] }))
      .toEqual({ required: false, countries: ['ZA', 'KE'] });
    expect(bankAccountStepFor({ enabled: false })).toBeNull();
    expect(bankAccountStepFor(undefined)).toBeNull();
  });

  it('is on a multi-ID flow too', () => {
    const multi = { bankAccount: { enabled: true }, multiId: { count: 2, minPassed: 2 } };
    expect(hasBankAccountStep(multi)).toBe(true);
    // After the last ID's capture and selfie, the run walks on to the step.
    expect(stepAfterCapture(multi, ['NG/bvn', 'NG/nin'])).toBe('bank-account');
  });

  it('is offered whatever the ID or registry country is', () => {
    expect(hasBankAccountStep({ bankAccount: { enabled: true } })).toBe(true);
    expect(hasBankAccountStep({ bankAccount: { enabled: true, countries: ['KE'] } })).toBe(true);
    expect(hasBankAccountStep({})).toBe(false);
  });

  it('opens on the ID or registry country when offered, else the first offered', () => {
    expect(defaultBankAccountCountry(['NG', 'KE', 'ZA'], 'KE')).toBe('KE');
    expect(defaultBankAccountCountry(['ZA', 'KE'], 'GH')).toBe('ZA');
    expect(defaultBankAccountCountry(['ZA', 'KE'], null)).toBe('ZA');
  });

  it('comes after the address steps and before the questionnaire on a person\'s flow', () => {
    const order = buildStepOrder(individual({ hasPoa: true, hasBankAccount: true }));
    expect(order.slice(-4)).toEqual(['proof-of-address', 'bank-account', 'questionnaire', 'submitted']);
    expect(buildStepOrder(individual())).not.toContain('bank-account');
  });

  it('comes once on a multi-ID flow, after the last ID, and its progress sits past every ID', () => {
    const options = (index: number) => individual({ hasBankAccount: true, multiId: { index, count: 3 } });
    const order = buildStepOrder(options(2));
    expect(order.filter((s) => s === 'bank-account')).toHaveLength(1);
    expect(order.slice(order.indexOf('liveness'))).toEqual(['liveness', 'bank-account', 'questionnaire', 'submitted']);
    // Three ID pairs and the selfie come before it, whichever ID is current.
    const before = getStepPosition('liveness', options(2));
    expect(getStepPosition('bank-account', options(2))).toEqual({ index: before.index + 1, total: before.total });
    expect(getStepPosition('bank-account', options(0))).toEqual(getStepPosition('bank-account', options(2)));
  });

  it('walks there and on from Proof of Address and the address section', () => {
    const config = { bankAccount: { enabled: true }, questionnaire: { fields: [{ key: 'q', label: 'Q', type: 'text' as const }] } };
    expect(stepAfterProofOfAddress(config)).toBe('bank-account');
    expect(stepAfterAddress(config)).toBe('bank-account');
    expect(stepAfterBankAccount(config)).toBe('questionnaire');
    expect(stepAfterBankAccount({})).toBe('submitted');
  });

  it('sits in the business section after the paperwork, before the questionnaire', () => {
    const config = {
      business: { country: 'NG' },
      bankAccount: { enabled: true },
      questionnaire: { fields: [{ key: 'q', label: 'Q', type: 'text' as const }] },
    };
    expect(nextBusinessStep('business-details', config)).toBe('bank-account');
    expect(nextBusinessStep('bank-account', config)).toBe('questionnaire');
    expect(prevBusinessStep('questionnaire', config)).toBe('bank-account');
    const order = buildStepOrder({ ...individual(), isBusiness: true, business: config.business, hasBankAccount: true });
    expect(order.indexOf('bank-account')).toBeLessThan(order.indexOf('questionnaire'));
  });
});

describe('what the person entered', () => {
  const ng = previewBankAccountFields('NG', 'person');
  const zaPerson = previewBankAccountFields('ZA', 'person');
  const zaBusiness = previewBankAccountFields('ZA', 'business');

  it('checks each served field: digits within their length, ignoring spaces and dashes', () => {
    expect(validateBankAccountFields(ng, { accountNumber: '012-345 6789' })).toEqual({});
    expect(validateBankAccountFields(ng, { accountNumber: '12345' })).toEqual({ accountNumber: 'Enter the account number: 10 digits.' });
    expect(validateBankAccountFields(ng, { accountNumber: '01234ABCDE' })).toEqual({ accountNumber: 'Enter the account number: 10 digits.' });
  });

  it('wants every South African field: the type from its options and the 13-digit ID number', () => {
    expect(validateBankAccountFields(zaPerson, { accountNumber: '1443535328' })).toEqual({
      accountType: 'Choose the account type.', idNumber: 'Enter the South African ID number: 13 digits.',
    });
    expect(validateBankAccountFields(zaPerson, { accountNumber: '1443535328', accountType: 'cheque', idNumber: '8203170496089' }))
      .toEqual({ accountType: 'Choose the account type.' });
    expect(validateBankAccountFields(zaPerson, { accountNumber: '1443535328', accountType: 'savings', idNumber: '820317 0496089' })).toEqual({});
    expect(validateBankAccountFields(zaBusiness, { accountNumber: '4088123456', accountType: 'current', registrationNumber: 'X' }))
      .toEqual({ registrationNumber: 'Enter the company registration number: 2 to 40 characters.' });
  });

  it('hides the number the server already holds: a South African ID, or a South African registry', () => {
    const picked = (selectedIdType: string) => ({ selectedIdType });
    expect(shownBankAccountFields(zaPerson, 'person', 'ZA', picked('national-id')).map((f) => f.key)).toEqual(['accountNumber', 'accountType']);
    // A South African passport's number is not the ID number the banks check.
    expect(shownBankAccountFields(zaPerson, 'person', 'ZA', picked('passport')).map((f) => f.key)).toEqual(['accountNumber', 'accountType', 'idNumber']);
    expect(shownBankAccountFields(zaPerson, 'person', 'NG', picked('bvn')).map((f) => f.key)).toEqual(['accountNumber', 'accountType', 'idNumber']);
    expect(shownBankAccountFields(zaBusiness, 'business', 'ZA').map((f) => f.key)).toEqual(['accountNumber', 'accountType']);
    expect(shownBankAccountFields(zaBusiness, 'business', 'KE').map((f) => f.key)).toEqual(['accountNumber', 'accountType', 'registrationNumber']);
  });

  it('hides the South African ID number when any of a multi-ID flow\'s IDs is the national ID', () => {
    const slots = (...idTypes: string[]) => ({ selectedIdType: null, multiIdSlots: idTypes.map((idType) => ({ idType })) });
    expect(personIdTypes(slots('passport', 'national-id'))).toEqual(['passport', 'national-id']);
    expect(shownBankAccountFields(zaPerson, 'person', 'ZA', slots('passport', 'national-id')).map((f) => f.key)).toEqual(['accountNumber', 'accountType']);
    expect(shownBankAccountFields(zaPerson, 'person', 'ZA', slots('passport', 'drivers-license')).map((f) => f.key))
      .toEqual(['accountNumber', 'accountType', 'idNumber']);
  });

  it('sends the picked country, the cleaned number and the other fields entered, and nothing when skipped', () => {
    expect(cleanAccountNumber('012 345-6789')).toBe('0123456789');
    expect(bankAccountPayload({
      country: 'ZA', bankCode: '470010', bankName: 'Capitec',
      values: { accountNumber: '1443 535 328', accountType: 'savings', idNumber: '820317 0496089' },
    })).toEqual({ country: 'ZA', bankCode: '470010', accountNumber: '1443535328', accountType: 'savings', idNumber: '8203170496089' });
    // A Nigerian applicant's Kenyan account goes as Kenyan.
    const entry = { country: 'KE' as const, bankCode: '1', bankName: 'KCB', values: { accountNumber: '1234567' } };
    expect(bankAccountSubmission({ enabled: true }, entry))
      .toEqual({ bankAccount: { country: 'KE', bankCode: '1', accountNumber: '1234567' } });
    expect(bankAccountSubmission({ enabled: true }, null)).toEqual({});
    expect(bankAccountSubmission({ enabled: true, countries: ['NG'] }, entry)).toEqual({});
    expect(bankAccountSubmission(undefined, entry)).toEqual({});
  });

  it('lands a refusal about the account back on the step', () => {
    const order = buildStepOrder(individual({ hasBankAccount: true }));
    for (const code of ['bank_account_required', 'invalid_bank_account', 'bank_account_country_mismatch', 'unknown_bank']) {
      expect(recoveryStepFor(code, order)).toBe('bank-account');
    }
  });
});
