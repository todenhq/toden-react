import { businessKey } from '../i18n/business-variants';
import type { PhoneOtpChannel } from '../lib/contact-channels';

// ─── Words the contact step picks by state ──────────────────────────────────

/**
 * The catalogue key for the step's description. Once a code is out it says
 * where the code went. Before that, a phone step that offers WhatsApp names
 * no channel, because the person has not chosen one yet; an SMS-only step
 * keeps saying SMS.
 */
export function contactDescriptionKey(opts: {
  channel: 'email' | 'phone';
  codeOut: boolean;
  alphanumeric: boolean;
  offered: readonly PhoneOtpChannel[];
  scopedBusiness: boolean;
}): string {
  const { channel, codeOut, alphanumeric, offered, scopedBusiness } = opts;
  const intro = channel === 'phone' && offered.includes('whatsapp') ? 'introAnyChannel' : 'intro';
  const state = codeOut ? (alphanumeric ? 'codeSentAlphanumeric' : 'codeSent') : intro;
  return businessKey(`contact.${channel}.${state}`, scopedBusiness);
}
