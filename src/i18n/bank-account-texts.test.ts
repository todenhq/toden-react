import { describe, expect, it } from 'vitest';
import { CUSTOMISABLE_KEYS } from './customisable';
import { consentProcessSteps } from '../steps/consent-copy';
import { bankAccountChoosePlaceholder, bankAccountFieldError } from '../lib/bank-account';
import type { VerificationConfigValue } from '../context/VerificationConfigContext';

// The bank account step's own copy is the catalogue's `bankAccount` group: the
// screen's words and the consent row are customisable, a person's and a
// business's apart; the errors, placeholders, loading line and Sandbox hint
// keep the SDK's wording.

describe('bank account texts', () => {
  it('are catalogue keys the editor does not list (its 300 cap), still read a person and a business apart', () => {
    for (const key of ['bankAccount.title', 'bankAccount.title.business', 'bankAccount.bankLabel', 'welcome.process.bankAccount']) {
      expect(CUSTOMISABLE_KEYS.has(key), key).toBe(false);
    }

    const labels = (isBusiness: boolean) =>
      consentProcessSteps({ bankAccount: { enabled: true } } as VerificationConfigValue, { isBusiness, scope: null }).map((s) => s.label);
    expect(labels(false)).toContain('Confirm your bank account');
    expect(labels(true)).toContain("Confirm the business's bank account");
  });

  it('keep the errors and placeholders as the SDK wrote them', () => {
    for (const key of ['bankAccount.error.load', 'bankAccount.error.chooseBank', 'bankAccount.bank.placeholder', 'bankAccount.sandbox']) {
      expect(CUSTOMISABLE_KEYS.has(key), key).toBe(false);
    }
  });

  it('word the field problems from the catalogue', () => {
    const accountType = { key: 'accountType' as const, label: 'Account type', kind: 'select' as const, options: [{ value: 'cheque', label: 'Cheque' }] };
    expect(bankAccountChoosePlaceholder(accountType)).toBe('Choose the account type');
    expect(bankAccountFieldError(accountType, '')).toBe('Choose the account type.');
    const kenya = { key: 'accountNumber' as const, label: 'Account number', kind: 'digits' as const, minLength: 5 };
    expect(bankAccountFieldError(kenya, '12')).toBe('Enter the account number: at least 5 digits.');
    expect(bankAccountFieldError({ ...kenya, minLength: undefined }, '')).toBe('Enter the account number.');
  });
});
