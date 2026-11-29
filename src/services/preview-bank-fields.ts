import type { BankAccountField, BankAccountHolder } from '../lib/bank-account';

// The fields the server serves with each country's bank list (GET
// /bank-account/banks), mirrored for the builder preview, which asks no server.
// Keep in step with the server's table.

const ACCOUNT_TYPE: BankAccountField = {
  placeholder: 'Choose the account type',
  key: 'accountType',
  label: 'Account type',
  kind: 'select',
  options: [
    { value: 'current', label: 'Current (cheque)' },
    { value: 'savings', label: 'Savings' },
    { value: 'transmission', label: 'Transmission' },
  ],
};

/** PURE. The fields a country asks this holder for, as the server serves them. */
export function previewBankAccountFields(country: string, holder: BankAccountHolder): BankAccountField[] {
  if (country === 'NG') {
    return [{ key: 'accountNumber', label: 'Account number', kind: 'digits', minLength: 10, maxLength: 10, placeholder: '0123456789', hint: 'Your 10-digit NUBAN.' }];
  }
  if (country === 'KE') return [{ key: 'accountNumber', label: 'Account number', kind: 'digits', minLength: 5, maxLength: 20, placeholder: '1234567890' }];
  const accountNumber: BankAccountField = { key: 'accountNumber', label: 'Account number', kind: 'digits', minLength: 6, maxLength: 16, placeholder: '62001234567' };
  if (holder === 'business') {
    return [accountNumber, ACCOUNT_TYPE, {
      key: 'registrationNumber', label: 'Company registration number', kind: 'text', minLength: 2, maxLength: 40,
      placeholder: '2015/123456/07', hint: 'The bank checks the account against the company it is registered to.',
    }];
  }
  return [accountNumber, ACCOUNT_TYPE, {
    key: 'idNumber', label: 'South African ID number', kind: 'digits', minLength: 13, maxLength: 13, placeholder: '8001015009087',
    hint: 'The bank checks the account against the ID number of its holder.',
  }];
}
