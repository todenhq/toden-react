import type { TextGroup } from '../types';

// The tester's "Test data" control beside the phone and email fields and its
// "Test numbers" / "Test emails" sheet (components/TestContactsPicker.tsx),
// offered in Sandbox and Development only. A tester tool, never applicant
// copy, so none of it is customisable. One label per delivery outcome the
// server publishes (lib/test-contacts.ts TEST_CONTACT_OUTCOME_KEYS); any other
// outcome shows the server's. The same keys and wording as the React Native
// and Flutter SDKs.

const PHONE_OUTCOMES: Array<[string, string]> = [
  ['verified', 'Verifies first time'],
  ['whatsappUndeliverable', 'WhatsApp fails, then text message'],
  ['smsFallbackRefused', 'WhatsApp and text message fail'],
  ['deliveryUnknown', 'Delivery unknown'],
  ['notServed', 'Number not served'],
  ['sendLimit', 'Send limit reached'],
  ['wrongCode', 'Every code is wrong'],
];

const EMAIL_OUTCOMES: Array<[string, string]> = [
  ['verified', 'Verifies first time'],
  ['undeliverable', 'Bounces'],
  ['sendFailed', 'Send fails'],
  ['wrongCode', 'Every code is wrong'],
  ['sendLimit', 'Send limit reached'],
];

export const TEST_CONTACTS_TEXTS: TextGroup = {
  id: 'testContacts',
  title: 'Tester tools: test numbers and emails',
  entries: [
    { key: 'testContacts.control', label: 'Test contacts: control beside the phone or email field', default: 'Test data' },
    { key: 'testContacts.body', label: 'Test contacts: sheet description', default: 'Pick the outcome to simulate' },
    { key: 'testContacts.phone.title', label: 'Test contacts: phone sheet title', default: 'Test numbers' },
    { key: 'testContacts.email.title', label: 'Test contacts: email sheet title', default: 'Test emails' },
    ...PHONE_OUTCOMES.map(([outcome, text]) => ({
      key: `testContacts.phone.outcome.${outcome}`,
      label: `Test numbers: ${text}`,
      default: text,
    })),
    ...EMAIL_OUTCOMES.map(([outcome, text]) => ({
      key: `testContacts.email.outcome.${outcome}`,
      label: `Test emails: ${text}`,
      default: text,
    })),
  ],
};
