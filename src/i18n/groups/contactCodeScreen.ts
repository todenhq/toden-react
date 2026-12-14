import type { TextEntry } from '../types';

// The code screen and the entry screens of the contact steps, laid out as the
// chip intro is (steps/ContactCodePanel.tsx, steps/ContactEntryPanel.tsx; user,
// 2026-12-13, as React Native): the title with the code's length beside the
// channel's hero and where to look, the Sandbox and Development test-mode
// pill, the card saying where the code went (with Change) and keeping it
// private, the verified line, and the entry screens' titles and lines. Not
// customisable; an organisation's own `contact.*.codeSent` text still wins
// over the line under the code screen's title. The same keys and wording as
// the React Native and Flutter SDKs.

export const CONTACT_CODE_SCREEN_TEXTS: TextEntry[] = [
  { key: 'contact.codeScreen.enterCode', label: 'Code screen: title', default: 'Enter the {codeLength}-digit code', placeholders: ['codeLength'] },
  { key: 'contact.codeScreen.enterCodeAlphanumeric', label: 'Code screen: title (letters and digits)', default: 'Enter the {codeLength}-character code', placeholders: ['codeLength'] },
  { key: 'contact.codeScreen.hintWhatsapp', label: 'Code screen: where to look, WhatsApp', default: 'Open WhatsApp to find your code.' },
  { key: 'contact.codeScreen.hintSms', label: 'Code screen: where to look, text message', default: 'Check your messages for your code.' },
  { key: 'contact.codeScreen.hintEmail', label: 'Code screen: where to look, email', default: 'Check your inbox and spam folder.' },
  { key: 'contact.codeScreen.testModeTitle', label: 'Code screen: test mode pill, bold start', default: 'Test mode' },
  { key: 'contact.codeScreen.testModeBody', label: 'Code screen: test mode pill, the line', default: 'Use {code}. No real code was sent.', placeholders: ['code'] },
  { key: 'contact.codeScreen.sentOnWhatsapp', label: 'Code screen: card, sent on WhatsApp', default: 'Sent on WhatsApp' },
  { key: 'contact.codeScreen.sentBySms', label: 'Code screen: card, sent by SMS', default: 'Sent by SMS' },
  { key: 'contact.codeScreen.sentByEmail', label: 'Code screen: card, sent by email', default: 'Sent by email' },
  { key: 'contact.codeScreen.change', label: 'Code screen: Change button', default: 'Change' },
  { key: 'contact.codeScreen.changePhone', label: 'Code screen: Change button, name for screen readers (phone)', default: 'Change phone number' },
  { key: 'contact.codeScreen.changeEmail', label: 'Code screen: Change button, name for screen readers (email)', default: 'Change email address' },
  { key: 'contact.codeScreen.privateTitle', label: 'Code screen: card, keep it private', default: 'Keep this code private' },
  { key: 'contact.codeScreen.privateCompany', label: 'Code screen: card, nobody will ask (organisation named)', default: 'No one from Toden or {company} will ask for it.', placeholders: ['company'] },
  { key: 'contact.codeScreen.privateNoCompany', label: 'Code screen: card, nobody will ask', default: 'Don’t share it with anyone.' },
  { key: 'contact.codeScreen.verifiedPhone', label: 'Code screen: verified (phone)', default: 'Number confirmed' },
  { key: 'contact.codeScreen.verifiedEmail', label: 'Code screen: verified (email)', default: 'Email confirmed' },
  { key: 'contact.entry.emailTitle', label: 'Email entry: title beside the hero', default: 'Confirm your email' },
  { key: 'contact.entry.emailTitle.business', label: 'Email entry: title beside the hero (business)', default: 'Confirm your business email' },
  { key: 'contact.entry.emailIntro', label: 'Email entry: line under the title', default: "We'll send a code to check this address is yours." },
  { key: 'contact.entry.phoneTitle', label: 'Phone entry: title beside the hero', default: 'Confirm your phone number' },
  { key: 'contact.entry.phoneTitle.business', label: 'Phone entry: title beside the hero (business)', default: 'Confirm your business phone number' },
  { key: 'contact.entry.phoneIntroBoth', label: 'Phone entry: line, WhatsApp and SMS offered', default: "We'll send a code by WhatsApp or SMS to check it's yours." },
  { key: 'contact.entry.phoneIntroSms', label: 'Phone entry: line, SMS only', default: "We'll send a code by SMS to check it's yours." },
  { key: 'contact.entry.phoneIntroWhatsapp', label: 'Phone entry: line, WhatsApp only', default: "We'll send a code by WhatsApp to check it's yours." },
];
