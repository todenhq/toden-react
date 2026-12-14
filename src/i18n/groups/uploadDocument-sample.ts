import type { TextEntry } from '../types';

// "Use a sample document", offered in Sandbox only beside a document input
// (components/SampleDocumentAction.tsx). The samples' own names come from the server.

export const UPLOAD_DOCUMENT_SAMPLE_ENTRIES: TextEntry[] = [
  { key: 'uploadDocument.sample.use', label: 'Sandbox: use a sample document', default: 'Use a sample document' },
  { key: 'uploadDocument.sample.pickerTitle', label: 'Sandbox: sample picker title', default: 'Choose a sample document' },
  {
    key: 'uploadDocument.sample.pickerBody',
    label: 'Sandbox: sample picker description',
    default: 'Made-up test documents for Sandbox. Nothing is uploaded from your device.',
    multiline: true,
  },
  {
    key: 'uploadDocument.sample.failed',
    label: 'Sandbox: sample could not load',
    default: 'The sample could not be loaded. Try again, or capture a document instead.',
    multiline: true,
  },
];
