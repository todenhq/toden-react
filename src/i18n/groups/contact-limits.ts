import type { TextEntry } from '../types';

/**
 * Why Core would not send a code (a 429 with a `reason`), in words the person
 * can act on (owner, 2026-12-10; lib/contact-rate-limit.ts). A known wait
 * counts down live, so its sentence has one form per unit and number. Errors,
 * so none is customisable in the dashboard editor. Pinned word for word by the
 * shared vectors' `texts`, which the React Native and Flutter SDKs read too.
 */
export const CONTACT_LIMIT_TEXTS: TextEntry[] = [
  {
    key: 'contact.error.waitSecond',
    label: 'Error: a new code in 1 second',
    default: 'A code was just sent to this number. You can ask for a new one in {count} second.',
    multiline: true,
    placeholders: ['count'],
  },
  {
    key: 'contact.error.waitSeconds',
    label: 'Error: a new code in some seconds',
    default: 'A code was just sent to this number. You can ask for a new one in {count} seconds.',
    multiline: true,
    placeholders: ['count'],
  },
  {
    key: 'contact.error.waitMinute',
    label: 'Error: a new code in 1 minute',
    default: 'A code was just sent to this number. You can ask for a new one in {count} minute.',
    multiline: true,
    placeholders: ['count'],
  },
  {
    key: 'contact.error.waitMinutes',
    label: 'Error: a new code in some minutes',
    default: 'A code was just sent to this number. You can ask for a new one in {count} minutes.',
    multiline: true,
    placeholders: ['count'],
  },
  {
    key: 'contact.error.destinationLimit',
    label: 'Error: this number had several codes',
    default: 'This number has had several codes recently. Please wait a few minutes and try again.',
    multiline: true,
  },
  {
    key: 'contact.error.sessionCodeLimit',
    label: 'Error: no more codes for this verification',
    default: "You've reached the number of codes for this verification. Please start again or contact {orgName}.",
    multiline: true,
    placeholders: ['orgName'],
  },
  {
    key: 'contact.error.limitedTryLater',
    label: 'Error: codes cannot be sent for a few minutes',
    default: "We can't send a code right now. Please try again in a few minutes.",
    multiline: true,
  },
];
