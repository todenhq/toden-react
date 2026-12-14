import { describe, expect, it } from 'vitest';
import { VerificationApiError } from '../services/api';
import { describeSendError } from './contact-errors';
import { sendRefusalError } from './contact-engine-refusals';
import type { EngineAnswer } from './contact-engine-types';

// Core answers 422 `phone_country_not_supported` for a country it cannot text.
const BODY = { error: 'phone_country_not_supported', message: "We can't send a text message code to numbers in this country yet. Please verify another way." };
const clock = { date: null, retryAfter: null, receivedAtMs: 0 };
const refused = (status: number, body = BODY): EngineAnswer => ({
  kind: 'http',
  status,
  body,
  clock,
  error: new VerificationApiError(body.message, status, body.error, body),
});

describe('an unpriced phone country (422)', () => {
  it('shows the country copy with Core\'s sentence on the phone step', () => {
    expect(sendRefusalError(refused(422), { previewMode: false, contactChannel: 'phone' })).toEqual({
      key: 'contact.error.countryNotSupported',
      serverMessage: BODY.message,
      source: 'engine',
    });
  });

  it('the legacy describer words it as the country copy too', () => {
    const err = new VerificationApiError(BODY.message, 422, BODY.error, BODY);
    expect(describeSendError(err)).toBe('Phone verification is not available for numbers in this country yet.');
  });
});
