import type { TextEntry } from '../types';

/**
 * The phone code engine's words (M5): how the code's delivery stands, when it
 * can be resent, and the refusals that only the engine gives. Status lines and
 * errors, so none is customisable in the dashboard editor; the three refusals
 * that carry Core's own sentence take an integrator's `texts` override first
 * (lib/contact-engine-copy.ts refusalText). Pinned word for word by the shared
 * vectors' `texts`, which the React Native and Flutter SDKs read too.
 */
export const CONTACT_DELIVERY_TEXTS: TextEntry[] = [
  // No line while a code is on its way or sent (owner, 2026-12-10): only news the person must know.
  {
    key: 'contact.delivery.smsFallbackSent',
    label: 'Code delivery: sent by SMS instead of WhatsApp',
    default: "We've sent your code by text message instead.",
  },
  { key: 'contact.delivery.expired', label: 'Code delivery: code expired', default: 'This code has expired. Send a new one.' },
  {
    key: 'contact.delivery.unknown',
    label: 'Code delivery: not confirmed',
    default: 'Your code may still arrive. Enter it when it does, or resend the code.',
    multiline: true,
  },
  {
    // A WhatsApp code Core cannot confirm yet (its grace period after a refused SMS fallback,
    // or the SDK stopped asking): it may still arrive and still works.
    key: 'contact.delivery.unknownWhatsapp',
    label: 'Code delivery: not confirmed on WhatsApp',
    default: 'Your code may still arrive on WhatsApp. Enter it when it does, or resend the code.',
    multiline: true,
  },
  {
    key: 'contact.delivery.unknownWhatsappNoResend',
    label: 'Code delivery: not confirmed on WhatsApp, no resend',
    default: 'Your code may still arrive on WhatsApp. Enter it when it does.',
    multiline: true,
  },
  {
    // When the only control is "Send a new code" (a used-up code), the line names it (M5R2-01).
    key: 'contact.delivery.unknownSendNew',
    label: 'Code delivery: not confirmed, send a new code',
    default: 'We could not confirm delivery yet. Wait a moment or send a new code.',
    multiline: true,
  },
  {
    key: 'contact.delivery.unknownNoResend',
    label: 'Code delivery: not confirmed, no resend',
    default: 'Your code may still arrive. Enter it when it does.',
  },
  {
    key: 'contact.delivery.failed',
    label: 'Code delivery: failed',
    default: 'We could not send the code. Resend the code to try again.',
  },
  {
    key: 'contact.delivery.failedSendNew',
    label: 'Code delivery: failed, send a new code',
    default: 'We could not send the code. Send a new code to try again.',
  },
  { key: 'contact.delivery.failedNoResend', label: 'Code delivery: failed, no resend', default: 'We could not send the code.' },
  {
    // Core's `delivery.reason` `sms_fallback_refused`: WhatsApp did not confirm the code and the
    // text message that should have followed it could not be sent.
    key: 'contact.delivery.failedFallbackRefused',
    label: 'Code delivery: failed on WhatsApp and by text',
    default: 'We could not send your code by WhatsApp or by text message. Resend the code to try again.',
    multiline: true,
  },
  {
    key: 'contact.delivery.failedFallbackRefusedSendNew',
    label: 'Code delivery: failed on WhatsApp and by text, send a new code',
    default: 'We could not send your code by WhatsApp or by text message. Send a new code to try again.',
    multiline: true,
  },
  {
    key: 'contact.delivery.failedFallbackRefusedNoResend',
    label: 'Code delivery: failed on WhatsApp and by text, no resend',
    default: 'We could not send your code by WhatsApp or by text message.',
    multiline: true,
  },
  {
    // `label` is the control's own words as the organisation has them, so the
    // countdown leads with the same words the accessible name holds: the visible
    // label, not the ticking time (accepted deviation from a strict WCAG 2.5.3 reading, round 4).
    key: 'contact.delivery.resendIn',
    label: 'Resend: waiting',
    default: '{label} in {time}',
    placeholders: ['label', 'time'],
  },
  {
    // A waiting control is named "{its visible label}, not available yet": the name
    // holds the visible label, renamed or not, never the ticking time (M5R2-08; no WCAG 2.5.3 conformance claimed).
    key: 'contact.a11y.notAvailableYet',
    label: 'Waiting control: screen reader suffix',
    default: 'not available yet',
  },
  { key: 'contact.delivery.resendReady', label: 'Resend: ready announcement', default: 'You can resend the code now.' },
  {
    // Said instead when the only control is the "Send a new code" button (round 4, A11Y-01).
    key: 'contact.delivery.sendNewReady',
    label: 'Send a new code: ready announcement',
    default: 'You can send a new code now.',
  },
  {
    key: 'contact.delivery.resendLimit',
    label: 'Resend: no more codes',
    default: 'No more codes can be sent. Enter the last code you received.',
    multiline: true,
  },
  {
    key: 'contact.delivery.resendPaused',
    label: 'Resend: paused',
    default: 'Codes cannot be resent right now. Enter the last code you received.',
    multiline: true,
  },
  {
    key: 'contact.error.countryNotSupported',
    label: 'Error: country not supported',
    default: 'Phone verification is not available for numbers in this country yet.',
    multiline: true,
  },
  {
    key: 'contact.error.numberTypeNotSupported',
    label: 'Error: number type not supported',
    default: 'This number cannot receive verification codes. Use a mobile number.',
    multiline: true,
  },
  {
    key: 'contact.error.engineUnavailable',
    label: 'Error: codes briefly unavailable',
    default: 'Phone codes are briefly unavailable. Try again in a moment.',
  },
  {
    key: 'contact.error.codeAlreadyUsed',
    label: 'Error: code already used',
    default: 'This code has already been used. Send a new code to continue.',
  },
  {
    key: 'contact.error.codeAlreadySent',
    label: 'Error: code already sent',
    default: 'A code was already sent to this number. Enter that code to continue.',
    multiline: true,
  },
  {
    key: 'contact.error.resendInstead',
    label: 'Error: ask for a resend instead',
    default: 'We cannot start a new code for this number yet. Resend the code instead.',
    multiline: true,
  },
  {
    key: 'contact.error.sendNotYet',
    label: 'Error: cannot send a new code yet',
    default: 'We cannot send a new code to this number yet. Try again in a few minutes.',
    multiline: true,
  },
];
