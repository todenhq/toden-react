import type { TextGroup } from '../types';

/**
 * The bank account step (steps/BankAccountStep.tsx). The fields' own labels,
 * placeholders and hints are served by the server with each country's bank
 * list, so they are not here; this is the step's own copy around them.
 *
 * Mirrored by the React Native SDK (src/i18n/bank-account.ts and
 * defaults/bankAccount.ts) and the Flutter SDK
 * (lib/src/i18n/defaults_bank_account.dart): the same keys, the same wording.
 */
export const BANK_ACCOUNT_TEXTS: TextGroup = {
  id: 'bankAccount',
  title: 'Bank Account',
  entries: [
    { key: 'bankAccount.title', label: 'Title', default: 'Your bank account' },
    {
      key: 'bankAccount.description',
      label: 'Description',
      default: 'The account you want to be paid into. It must be in your name.',
      multiline: true,
    },
    { key: 'bankAccount.title.business', label: 'Title (business)', default: "Your business's bank account" },
    {
      key: 'bankAccount.description.business',
      label: 'Description (business)',
      default: "The account the business is paid into. It must be in the business's registered name.",
      multiline: true,
    },
    { key: 'bankAccount.countryLabel', label: 'Country: label', default: 'Country of the bank account' },
    { key: 'bankAccount.country.placeholder', label: 'Country: placeholder', default: 'Choose a country' },
    { key: 'bankAccount.country.change', label: 'Country: change', default: 'Change' },
    { key: 'bankAccount.country.choose', label: 'Country: choose', default: 'Choose the country of the bank account' },
    { key: 'bankAccount.country.search', label: 'Country: search', default: 'Search countries' },
    { key: 'bankAccount.country.noMatches', label: 'Country: no matches', default: 'No countries match' },
    { key: 'bankAccount.country.selected', label: 'Country: selected', default: 'Selected' },
    { key: 'bankAccount.country.yourLocation', label: 'Country: your location', default: 'Your location' },
    { key: 'bankAccount.bankLabel', label: 'Bank: label', default: 'Bank' },
    { key: 'bankAccount.bankSheetTitle', label: 'Bank: list title', default: 'Your bank' },
    { key: 'bankAccount.bank.placeholder', label: 'Bank: placeholder', default: 'Choose your bank' },
    { key: 'bankAccount.bank.loading', label: 'Bank: loading', default: 'Loading banks…' },
    {
      key: 'bankAccount.note',
      label: 'How it is checked',
      default: 'We check with the bank that this account is in your name. The account number is never shown in full.',
      multiline: true,
    },
    {
      key: 'bankAccount.note.business',
      label: 'How it is checked (business)',
      default:
        "We check with the bank that this account is in the business's registered name. The account number is never shown in full.",
      multiline: true,
    },
    {
      key: 'bankAccount.sandbox',
      label: 'Sandbox hint',
      default:
        "Sandbox: Pick any bank. Account numbers ending 0000 match, 1111 are a close match, 2222 are someone else's, 3333 do not exist and 9999 cannot be checked.",
      multiline: true,
    },
    { key: 'bankAccount.skip', label: 'Skip', default: 'Skip for now' },
    { key: 'bankAccount.error.loadTitle', label: 'Error: banks not loaded, title', default: 'Banks not loaded' },
    {
      key: 'bankAccount.error.load',
      label: 'Error: banks not loaded',
      default: 'We could not load the list of banks. Check your connection and try again.',
    },
    { key: 'bankAccount.error.retry', label: 'Error: try again', default: 'Try again' },
    { key: 'bankAccount.error.chooseBank', label: 'Error: no bank chosen', default: 'Choose your bank.' },
    // A field the server describes, named in a sentence: `{field}` is its label.
    { key: 'bankAccount.field.the', label: 'Field in a sentence', default: 'the {field}', placeholders: ['field'] },
    { key: 'bankAccount.field.choose', label: 'Field: choice placeholder', default: 'Choose {field}', placeholders: ['field'] },
    { key: 'bankAccount.error.choose', label: 'Error: nothing chosen', default: 'Choose {field}.', placeholders: ['field'] },
    { key: 'bankAccount.error.enter', label: 'Error: enter the field', default: 'Enter {field}.', placeholders: ['field'] },
    {
      key: 'bankAccount.error.enterLength',
      label: 'Error: enter the field, with its length',
      default: 'Enter {field}: {length}.',
      placeholders: ['field', 'length'],
    },
    { key: 'bankAccount.length.exact', label: 'Length: exact', default: '{count} {unit}', placeholders: ['count', 'unit'] },
    {
      key: 'bankAccount.length.range',
      label: 'Length: range',
      default: '{min} to {max} {unit}',
      placeholders: ['min', 'max', 'unit'],
    },
    { key: 'bankAccount.length.atLeast', label: 'Length: at least', default: 'at least {min} {unit}', placeholders: ['min', 'unit'] },
    { key: 'bankAccount.length.atMost', label: 'Length: at most', default: 'at most {max} {unit}', placeholders: ['max', 'unit'] },
    { key: 'bankAccount.unit.digits', label: 'Unit: digits', default: 'digits' },
    { key: 'bankAccount.unit.characters', label: 'Unit: characters', default: 'characters' },
    { key: 'bankAccount.field.accountNumber', label: 'Field: account number (older servers)', default: 'Account number' },
  ],
};
