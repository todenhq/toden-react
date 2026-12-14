import type { PhoneOtpChannel } from './contact-channels';

// ─── The contact step's request bodies ──────────────────────────────────────
//
// Built in one place so the phone code engine (M5) cannot change what 4.5.0
// sent: `/contact/send` carries the session (so the server reads the OTP
// settings from the pinned workflow), the configured length and attempt
// budget for an older server, and the phone channel; `/contact/check` the
// session and the flow's country for billing. A send never carries a
// `clientRequestId`; only `/contact/resend` does.

export function contactSendBody(opts: {
  channel: 'email' | 'phone';
  destination: string;
  configuredLength: number;
  sessionId?: string | null;
  maxAttempts?: number | null;
  via: PhoneOtpChannel;
  /** The WhatsApp opt-in the person gave (lib/whatsapp-optin.ts). Phone only. */
  consent?: WhatsappConsent;
}) {
  const { channel, destination, configuredLength, sessionId, maxAttempts, via, consent } = opts;
  return {
    channel,
    destination,
    codeLength: configuredLength,
    ...(sessionId ? { sessionId } : {}),
    ...(maxAttempts != null ? { maxAttempts } : {}),
    ...(channel === 'email' ? {} : { via }),
    ...(channel === 'phone' && consent ? { consent } : {}),
  };
}

export type WhatsappConsent = {
  whatsappOptIn: { noticeId: string; locale: string; shownAt: string; fallbackShown: boolean };
};

export function contactCheckBody(opts: {
  challengeId: string;
  code: string;
  sessionId?: string | null;
  country?: string | null;
}) {
  const { challengeId, code, sessionId, country } = opts;
  return {
    challengeId,
    code,
    ...(sessionId ? { sessionId } : {}),
    ...(country ? { country } : {}),
  };
}
