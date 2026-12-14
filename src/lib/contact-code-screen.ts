import { parsePhoneNumberFromString } from 'libphonenumber-js/min';
import type { PhoneOtpChannel } from './contact-channels';
import type { WorkflowTexts } from '../i18n/types';
import { CUSTOMISABLE_KEYS } from '../i18n/customisable';
import { BUSINESS_VARIANT_BASES } from '../i18n/business-variants';

// ─── The code screen's helpful lines (user request 2026-12-13) ──────────────
//
// What the code and entry screens say (laid out as the chip intro, user
// 2026-12-13, as React Native): the title with the code's length, where to
// look, the card's "Sent on WhatsApp" and keeping the code private, the
// Sandbox test code, and the entry screens' titles and lines. Pure, so the
// rules are tested without mounting the step. The same rules as the React
// Native and Flutter SDKs.

/** How long the verified check shows before the flow moves on. */
export const VERIFIED_BEAT_MS = 700;
/** The gap between cells filling in when a pasted or autofilled code arrives. */
export const CASCADE_STEP_MS = 35;

/** The code screen's title, with the code's real length. */
export function enterCodeKey(alphanumeric: boolean): string {
  return alphanumeric ? 'contact.codeScreen.enterCodeAlphanumeric' : 'contact.codeScreen.enterCode';
}

/** The line under the title: where to look for the code, by the channel Core says carried it. */
export function codeHintKey(contact: 'email' | 'phone', channel: PhoneOtpChannel): string {
  if (contact === 'email') return 'contact.codeScreen.hintEmail';
  return channel === 'whatsapp' ? 'contact.codeScreen.hintWhatsapp' : 'contact.codeScreen.hintSms';
}

/** The card's caption for where the code went, by the channel Core says carried it. */
export function sentByKey(contact: 'email' | 'phone', channel: PhoneOtpChannel): string {
  if (contact === 'email') return 'contact.codeScreen.sentByEmail';
  return channel === 'whatsapp' ? 'contact.codeScreen.sentOnWhatsapp' : 'contact.codeScreen.sentBySms';
}

/** The privacy row's caption: naming the organisation when its name is known. */
export function privateCaption(company: string | null): { key: string; company?: string } {
  return company ? { key: 'contact.codeScreen.privateCompany', company } : { key: 'contact.codeScreen.privateNoCompany' };
}

/**
 * The organisation's name for the privacy row (hooks/useBranding.ts gives the
 * host's name, else the served one). None when unknown, or when it is Toden
 * itself, which the line already names.
 */
export function privacyCompany(name: string | null | undefined): string | null {
  const trimmed = name?.trim() ?? '';
  return trimmed === '' || trimmed.toLowerCase() === 'toden' ? null : trimmed;
}

/** The entry screen's title beside the hero. */
export function entryTitleKey(contact: 'email' | 'phone', scopedBusiness: boolean): string {
  const key = contact === 'email' ? 'contact.entry.emailTitle' : 'contact.entry.phoneTitle';
  return scopedBusiness ? `${key}.business` : key;
}

/** The entry screen's line: what the code is for, naming only the channels on offer for the number. */
export function entryIntroKey(contact: 'email' | 'phone', offered: readonly PhoneOtpChannel[]): string {
  if (contact === 'email') return 'contact.entry.emailIntro';
  const whatsapp = offered.includes('whatsapp');
  const sms = offered.includes('sms');
  if (whatsapp && sms) return 'contact.entry.phoneIntroBoth';
  return whatsapp ? 'contact.entry.phoneIntroWhatsapp' : 'contact.entry.phoneIntroSms';
}

/** A phone number as the phone field shows it (international, grouped); an email as typed. */
export function formatDestination(contact: 'email' | 'phone', destination: string): string {
  if (contact === 'email') return destination;
  return parsePhoneNumberFromString(destination)?.formatInternational() ?? destination;
}

/**
 * The code to type in test mode, or null outside it: Core sends no message in
 * Sandbox and Development and accepts all zeros of the configured length
 * (letters-and-digits codes too). Never in the builder preview.
 */
export function testModeCode(environment: unknown, previewMode: boolean | undefined, codeLength: number): string | null {
  if (previewMode || (environment !== 'SANDBOX' && environment !== 'DEVELOPMENT')) return null;
  return '0'.repeat(codeLength);
}

/** Whether the workflow wrote its own text for a key in any language. */
export function customisedText(texts: WorkflowTexts | null | undefined, key: string): boolean {
  return Object.values(texts ?? {}).some((byKey) => (byKey?.[key] ?? '').trim() !== '');
}

/**
 * Whether the screen shows the workflow's own words for a key: it wrote some,
 * and the key (or the text a business variant stands in for) is one a
 * workflow may reword. Any other key always reads as the SDK wrote it
 * (i18n/translate.ts), so its fixed line stays.
 */
export function takesOwnWords(texts: WorkflowTexts | null | undefined, key: string): boolean {
  const source = CUSTOMISABLE_KEYS.has(key) ? key : BUSINESS_VARIANT_BASES[key];
  return !!source && CUSTOMISABLE_KEYS.has(source) && customisedText(texts, source);
}

/**
 * How long each cell waits before its character pops in: a single typed
 * character pops at once; a pasted or autofilled code cascades left to right,
 * `step` apart, from the first cell that changed. Other cells get 0.
 */
export function cascadeDelays(previous: string, next: string, length: number, step = CASCADE_STEP_MS): number[] {
  let start = 0;
  while (start < previous.length && start < next.length && previous[start] === next[start]) start += 1;
  const arrived = next.length - start;
  return Array.from({ length }, (_, i) => (arrived > 1 && i >= start && i < next.length ? (i - start) * step : 0));
}
