import type { TextGroup } from '../types';

// The tester's "Test data" control beside a number-only ID field and its
// "Test IDs" sheet (components/TestIdsPicker.tsx), offered in Sandbox and
// Development only. A tester tool, never applicant copy, so none of it is
// customisable. One label per outcome a number-only ID is published with
// (lib/test-ids.ts TEST_ID_OUTCOMES); any other outcome shows the server's.

const OUTCOMES: Array<[string, string]> = [
  ['verified', 'Verified'],
  ['notFound', 'Not found'],
  ['govValidationFailed', 'Government check failed'],
  ['selfieMismatch', 'Selfie mismatch'],
  ['govDataMismatch', 'Government data mismatch'],
  ['providerError', 'Provider error'],
  ['unsupportedIdType', 'Unsupported ID type'],
  ['mediaNotFound', 'Media not found'],
  ['insufficientCredits', 'Insufficient credits'],
  ['systemError', 'System error'],
  ['idTypeNotEnabled', 'ID type not enabled'],
  ['govDbCheckDisabled', 'Government check turned off'],
  ['sandboxNotFound', 'Not found (legacy)'],
  ['sandboxFailed', 'Failed (legacy)'],
  ['ageRestricted', 'Outside the age limits'],
  ['ageUnverified', 'Age not verified'],
  ['identitySuspended', 'Identity suspended'],
];

export const TEST_IDS_TEXTS: TextGroup = {
  id: 'testIds',
  title: 'Tester tools: test IDs',
  entries: [
    { key: 'testIds.control', label: 'Test IDs: control beside the ID number', default: 'Test data' },
    { key: 'testIds.title', label: 'Test IDs: sheet title', default: 'Test IDs' },
    { key: 'testIds.body', label: 'Test IDs: sheet description', default: 'Pick the outcome to simulate' },
    ...OUTCOMES.map(([outcome, text]) => ({ key: `testIds.outcome.${outcome}`, label: `Test IDs: ${text}`, default: text })),
  ],
};
