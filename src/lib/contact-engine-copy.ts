import { defaultText } from '../i18n/translate';
import type { TextFn, TextVars, WorkflowTexts } from '../i18n/types';
import type { DeliveryStatus, EngineError } from './contact-engine-types';
import { WHATSAPP_UNAVAILABLE_FALLBACK_NAME } from './whatsapp-optin';

// ─── Words for the phone code engine ────────────────────────────────────────
//
// Three refusals carry a sentence from Core written for the person (UK
// English, no provider names): a country or number type the engine cannot
// reach, and the engine being briefly unavailable. For those three keys only,
// an integrator's own `texts` override wins, then Core's sentence, then ours.
// Core's sentence counts only at 1 to 200 characters once trimmed; a longer or
// empty one reads as no message and the SDK's own copy shows (round 5, F5).
// Every other refusal keeps the SDK's copy, so flag-off Core (which already
// sends `message` on email refusals) reads exactly as 4.5.0 did.

export const SERVER_MESSAGE_KEYS: ReadonlySet<string> = new Set([
  'contact.error.countryNotSupported',
  'contact.error.numberTypeNotSupported',
  'contact.error.engineUnavailable',
]);

const BASE_LANGUAGE = 'en';
const usable = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value : undefined;

/** The longest sentence from Core the SDK will put on screen (round 5, decision 11 F5). */
export const SERVER_MESSAGE_MAX_CHARS = 200;
/** Core's sentence, trimmed, only when it is 1 to 200 characters; the string measured is the string shown. */
const usableServerMessage = (value: unknown): string | undefined => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length >= 1 && trimmed.length <= SERVER_MESSAGE_MAX_CHARS ? trimmed : undefined;
};

/** Override in the language, then the English override, then Core's sentence, then the default. */
export function refusalText(opts: {
  key: string;
  serverMessage: string | null | undefined;
  texts?: WorkflowTexts | null;
  language?: string;
  t?: TextFn;
}): string {
  const { key, serverMessage, texts, language = BASE_LANGUAGE, t = defaultText } = opts;
  return usable(texts?.[language]?.[key]) ?? usable(texts?.[BASE_LANGUAGE]?.[key]) ?? usableServerMessage(serverMessage) ?? t(key);
}

export interface EngineCopy {
  t?: TextFn;
  texts?: WorkflowTexts | null;
  language?: string;
  /** Placeholders the error texts use (`{orgName}` in the WhatsApp refusal). */
  vars?: TextVars;
}

/** The alert text for the engine's recorded error, or null for none. */
export function engineErrorText(error: EngineError | null, copy: EngineCopy = {}): string | null {
  if (!error) return null;
  const t = copy.t ?? defaultText;
  if (error.source === 'engine' && SERVER_MESSAGE_KEYS.has(error.key)) {
    return refusalText({ key: error.key, serverMessage: error.serverMessage, texts: copy.texts, language: copy.language, t });
  }
  // With no organisation name to give, the "contact them" clause is left out.
  const orgName = copy.vars?.orgName;
  if (error.key === 'contact.error.cannotSendNow' && (!orgName || orgName === WHATSAPP_UNAVAILABLE_FALLBACK_NAME)) {
    return t('contact.error.cannotSendNowNoName');
  }
  // The plain description that stands in for an unknown name reads in the flow's language.
  const vars = orgName === WHATSAPP_UNAVAILABLE_FALLBACK_NAME ? { ...copy.vars, orgName: t('contact.error.orgFallbackName') } : copy.vars;
  return t(error.key, vars);
}

/**
 * The accessible name of a control that cannot be used yet: its visible label
 * as this organisation has it, then "not available yet". The name holds the
 * visible label and never the ticking time, so screen readers do not announce
 * every second (review M5R2-08). That is a deviation from a strict WCAG 2.5.3
 * reading for a label that shows a countdown; it is not a conformance claim.
 */
export function waitingName(label: string, t: TextFn = defaultText): string {
  return `${label}, ${t('contact.a11y.notAvailableYet')}`;
}

/** The icon each delivery status wears beside its words (never colour alone). */
export const DELIVERY_ICON: Readonly<Record<DeliveryStatus, 'spinner' | 'check' | 'info' | 'alert'>> = {
  pending: 'spinner',
  accepted: 'check',
  unknown: 'info',
  failed: 'alert',
};

/** Lines that are news rather than a delivery state: Core texted the code instead, or the code expired. */
const INFO_LINES: ReadonlySet<string> = new Set(['contact.delivery.smsFallbackSent', 'contact.delivery.expired']);

/** The icon beside a status line: an info icon for news, else the delivery's own. */
export const statusIcon = (delivery: DeliveryStatus | null, statusKey: string): 'spinner' | 'check' | 'info' | 'alert' =>
  INFO_LINES.has(statusKey) || delivery === null ? 'info' : DELIVERY_ICON[delivery];

/**
 * Moves focus to the code field inside `root`. The SDK renders inside shadow
 * roots, which `document` cannot see into, so the panel hands us its own
 * element and we search below it. Both field variants render one `input`.
 * False when there is no field, or it is disabled (a send still in flight):
 * the caller then tries again once it can take focus.
 */
export function focusCodeField(root: { querySelector(selector: string): unknown } | null | undefined): boolean {
  const input: unknown = root?.querySelector('input');
  if (!isFocusable(input) || input.disabled === true) return false;
  input.focus();
  return true;
}

function isFocusable(value: unknown): value is { focus: () => void; disabled?: unknown } {
  return typeof value === 'object' && value !== null && typeof (value as { focus?: unknown }).focus === 'function';
}
