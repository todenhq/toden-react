import { expect, it } from 'vitest';
import { retryAfterSeconds } from './resend-countdown';
import { describeInMonorepo } from '../__tests__/monorepo';
import { VECTORS } from '../__tests__/contact-engine-vectors';
import { defaultText } from '../i18n/translate';
import { engineErrorText } from './contact-engine-copy';
import {
  MAX_RATE_LIMIT_WAIT_SECONDS, isRateLimitCode, rateLimitCopy, rateLimitWaitSeconds, waitPhrase,
} from './contact-rate-limit';

// Why Core would not send a code, from the table the three SDKs share
// (sdk-flutter/test/contact_engine_vectors.json `rateLimits`, `waitPhrases`).

describeInMonorepo('send limits (shared vectors)', () => {
  it('counts down at most as long as the table says', () => {
    expect(MAX_RATE_LIMIT_WAIT_SECONDS).toBe(VECTORS.constants.maxRateLimitWaitSeconds);
  });

  it.each(VECTORS.rateLimits.map((row) => [row.name, row] as const))('%s', (_name, row) => {
    expect(isRateLimitCode(row.code)).toBe(true);
    const body = { error: row.code, ...(row.reason ? { reason: row.reason } : {}), ...(row.retryAfterSeconds !== null ? { retryAfterSeconds: row.retryAfterSeconds } : {}) };
    const wait = rateLimitWaitSeconds(body, row.retryAfter);
    expect(rateLimitCopy(row.reason, wait, row.channel)).toEqual({ key: row.key, waitSeconds: row.waitSeconds });
  });

  it.each(VECTORS.waitPhrases.map((row) => [row.seconds, row] as const))('%s seconds', (_s, row) => {
    expect(waitPhrase(row.seconds)).toEqual({ key: row.key, count: row.count });
  });
});

it('names the organisation when a verification has had all its codes', () => {
  const error = { key: 'contact.error.sessionCodeLimit', serverMessage: null, source: 'engine' as const };
  expect(engineErrorText(error, { t: defaultText, vars: { orgName: 'Acme Bank' } })).toBe(
    "You've reached the number of codes for this verification. Please start again or contact Acme Bank.",
  );
  expect(engineErrorText(error, { t: defaultText, vars: { orgName: 'the organisation that asked you to verify' } })).toBe(
    "You've reached the number of codes for this verification. Please start again or contact the organisation that asked you to verify.",
  );
});

it('is not a send limit for any other refusal', () => {
  expect([isRateLimitCode('send_failed'), isRateLimitCode(null)]).toEqual([false, false]);
});

it('an oversized Retry-After or retryAfterSeconds never throws and is no wait (security review L4)', () => {
  const huge = '99999999999999999999999';
  expect(retryAfterSeconds(huge)).toBe(60);
  expect(rateLimitWaitSeconds(null, huge)).toBeNull();
  expect(rateLimitWaitSeconds({ retryAfterSeconds: huge }, null)).toBeNull();
  expect(rateLimitWaitSeconds({ retryAfterSeconds: 1e30 }, null)).toBeNull();
});

