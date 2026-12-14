import { VerificationApiError } from '../services/api';
import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

// User-facing copy for the contact-verification send/check error codes. The
// texts live in the catalogue's `contact` group; this maps codes to keys.

const CHECK_ERRORS: Record<string, string> = {
  invalid_code: 'contact.error.invalidCode',
  challenge_expired: 'contact.error.codeExpired',
  too_many_attempts: 'contact.error.tooManyAttempts',
  challenge_not_found: 'contact.error.codeInvalid',
};

const SEND_ERRORS: Record<string, string> = {
  invalid_destination: 'contact.error.invalidDestination',
  send_rate_limited: 'contact.error.rateLimited',
  // An unpriced country (422): Core sends its own sentence too (contact-engine-refusals.ts shows it).
  phone_country_not_supported: 'contact.error.countryNotSupported',
  send_failed: 'contact.error.sendFailed',
  // A workflow that only sends by WhatsApp, while Core cannot (422).
  whatsapp_unavailable: 'contact.error.whatsappUnavailable',
  // Core no longer takes the notice the person saw (400): the step offers SMS when it can
  // (contact-engine-refusals.ts picks the WhatsApp-only wording otherwise).
  consent_notice_retired: 'contact.error.whatsappNoticeRefused',
  consent_notice_unknown: 'contact.error.whatsappNoticeRefused',
  // The organisation's credit ran out (402): nothing the person can fix, and no use retrying now.
  insufficient_credits: 'contact.error.cannotSendNow',
};

function errorKey(err: unknown, map: Record<string, string>): string {
  if (err instanceof VerificationApiError && err.code && map[err.code]) return map[err.code]!;
  if (map === SEND_ERRORS && err instanceof VerificationApiError && err.statusCode === 402) return 'contact.error.cannotSendNow';
  if (err instanceof TypeError) return 'contact.error.network';
  return 'contact.error.generic';
}

const describe = (err: unknown, map: Record<string, string>, t: TextFn): string => t(errorKey(err, map));

/**
 * A workflow that takes work addresses only refuses a free-provider one with
 * `invalid_destination` and this reason; an older server sends no reason.
 */
const CORPORATE_EMAIL_REQUIRED = 'corporate_email_required';

/** The catalogue key for a refused send (the phone code engine records it). */
export const sendErrorKey = (err: unknown): string =>
  err instanceof VerificationApiError &&
  err.code === 'invalid_destination' &&
  err.body?.reason === CORPORATE_EMAIL_REQUIRED
    ? 'contact.error.corporateEmailRequired'
    : errorKey(err, SEND_ERRORS);

export const describeSendError = (err: unknown, t: TextFn = defaultText): string => t(sendErrorKey(err));

/**
 * Whether a refused check means the CURRENT code is used up: the wrong entry
 * that spent its last attempt (`invalid_code` with `attemptsRemaining: 0`), or
 * a further check on a code already spent (`too_many_attempts`). The field is
 * then disabled until a new code is sent. A wrong code with attempts left, or
 * an older server that sends no count, is not.
 */
export function codeIsUsedUp(err: unknown): boolean {
  if (!(err instanceof VerificationApiError)) return false;
  if (err.code === 'too_many_attempts') return true;
  return err.code === 'invalid_code' && err.body?.attemptsRemaining === 0;
}

/**
 * Whether the server refused the code itself (wrong, used up or expired), as
 * opposed to the request failing. The step clears the field for these, and
 * keeps what was typed after a network failure so it can simply be retried.
 */
export function isWrongCode(err: unknown): boolean {
  return err instanceof VerificationApiError
    && (err.code === 'invalid_code' || err.code === 'too_many_attempts' || err.code === 'challenge_expired');
}

export const describeCheckError = (err: unknown, t: TextFn = defaultText): string =>
  codeIsUsedUp(err) ? t('contact.error.tooManyAttempts') : describe(err, CHECK_ERRORS, t);
