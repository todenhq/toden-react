import type { TextEntry } from '../types';

// The phone step's "Send the code by" row under the number and its Change
// sheet (components/ContactSendBy.tsx). Not customisable: the row frames the
// WhatsApp opt-in, whose button words are Core's own (lib/whatsapp-optin.ts).
// The channel names and hints are the contact group's. The same keys and
// wording as the React Native and Flutter SDKs.

export const CONTACT_SEND_BY_TEXTS: TextEntry[] = [
  { key: 'contact.sendBy.label', label: 'Send by: row label and sheet title', default: 'Send the code by' },
  { key: 'contact.sendBy.change', label: 'Send by: the row\'s Change link', default: 'Change' },
  { key: 'contact.sendBy.rowName', label: 'Send by: the row\'s name for screen readers', default: 'Send the code by {channel}, change', placeholders: ['channel'] },
  { key: 'contact.sendBy.sheetBody', label: 'Send by: sheet description', default: 'Choose how you get your code' },
];
