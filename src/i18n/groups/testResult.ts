import type { TextGroup } from '../types';

// The tester's "Test result" sheet (components/TestResultSheet.tsx), offered in
// Sandbox and Development only while the platform switch is on. A tester
// tool, never applicant copy, so none of it is customisable.

export const TEST_RESULT_TEXTS: TextGroup = {
  id: 'testResult',
  title: 'Tester tools',
  entries: [
    { key: 'testResult.tag', label: 'Test result: tag', default: 'For testers' },
    { key: 'testResult.title', label: 'Test result: title', default: 'Test result' },
    {
      key: 'testResult.body',
      label: 'Test result: description',
      default: 'Choose how this test verification ends. Every step still runs, and the result is filled with test data.',
      multiline: true,
    },
    { key: 'testResult.option.real', label: 'Test result: real result', default: 'Real result' },
    { key: 'testResult.option.approved', label: 'Test result: approved', default: 'Approved' },
    { key: 'testResult.option.review', label: 'Test result: in review', default: 'In review' },
    { key: 'testResult.option.declined', label: 'Test result: declined', default: 'Declined' },
    {
      key: 'testResult.change',
      label: 'Test result: header control, read aloud',
      default: 'Change test result, now {result}',
      placeholders: ['result'],
    },
    {
      key: 'testResult.indicator',
      label: 'Test result: banner indicator',
      default: 'Test result: {result}',
      placeholders: ['result'],
    },
  ],
};
