'use client';

import type { PhoneOtpChannel } from '../lib/contact-channels';
import type { TextFn } from '../i18n';

// The phone channels' names. The radio picker that lived here gave way to the
// "Send the code by" row and its sheet (components/ContactSendBy.tsx,
// 2026-12-13).

const NAME_KEYS: Record<PhoneOtpChannel, string> = {
  sms: 'contact.channel.sms',
  whatsapp: 'contact.channel.whatsapp',
};

/** A channel's display name ("SMS", "WhatsApp") from the text catalogue. */
export function channelName(channel: PhoneOtpChannel, t: TextFn): string {
  return t(NAME_KEYS[channel] ?? 'contact.channel.sms');
}
