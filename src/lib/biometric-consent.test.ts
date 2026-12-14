import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVerificationApi, VerificationApiError } from '../services/api';
import { createTextFn, defaultText } from '../i18n/translate';
import { BIOMETRIC_CONSENT_TEXTS } from '../i18n/groups/biometricConsent';
import {
  BIOMETRIC_CONSENT_TEXT_VERSION,
  biometricConsentCopy,
  biometricConsentStepOf,
  consentDocumentOf,
  consentLocale,
  readBiometricConsentCheck,
  retentionMonthsOf,
} from './biometric-consent';
import {
  agreeToBiometricConsent,
  checkBiometricConsent,
  hasAgreedInFlow,
  rememberAgreedInFlow,
} from './biometric-consent-flow';

const ENGLISH: Record<string, string> = Object.fromEntries(
  BIOMETRIC_CONSENT_TEXTS.entries.map((entry) => [entry.key, entry.default]),
);
const SHOW = { show: true, status: 'pending', trigger: 'US-IL', policyUrl: 'https://example.com/policy', retentionMonths: 24 };
const declinedError = () =>
  new VerificationApiError('Declined.', 409, 'session_declined', { error: 'session_declined', message: 'Declined.' });

describe('the biometric consent text', () => {
  it('uses the shared version and the exact English wording', () => {
    expect(BIOMETRIC_CONSENT_TEXT_VERSION).toBe('2026-12-11');
    const copy = biometricConsentCopy(defaultText, 24);
    expect(copy.title).toBe('Consent to use your face data');
    expect(copy.paragraphs).toEqual([
      'To verify your identity, we collect face geometry from your selfie and from the photo on your ID. This is biometric data.',
      'It is used only to confirm that you are the person on the ID and to detect fraud.',
      'It is shared with the organisation that asked you to verify, and processed by Toden on its behalf.',
      'It is kept for no longer than 24 months, and deleted sooner once it is no longer needed.',
    ]);
    expect(copy.policyLink).toBe('Read the biometric data policy');
    expect(copy.agree).toBe('Agree and continue');
    expect(copy.text).toBe([copy.title, ...copy.paragraphs].join('\n\n'));
  });

  it('names 36 months when the server gives no usable number', () => {
    expect(retentionMonthsOf(null)).toBe(36);
    expect(retentionMonthsOf(0)).toBe(36);
    expect(retentionMonthsOf(2.5)).toBe(36);
    expect(biometricConsentCopy(defaultText, null).text).toContain('no longer than 36 months');
  });

  it('carries no em dash', () => {
    expect(Object.values(ENGLISH).join(' ')).not.toContain('—');
  });

  it('sends the language the words were shown in', () => {
    const english = biometricConsentCopy(defaultText, 36);
    expect(consentLocale('en', english, english)).toBe('en');
    // No translation yet: the person read English.
    expect(consentLocale('fr', english, english)).toBe('en');
    const title = ENGLISH['biometricConsent.title'] ?? '';
    const t = createTextFn(undefined, 'pt-BR', {}, { [title]: 'Consentimento' });
    const shown = biometricConsentCopy(t, 36);
    expect(shown.title).toBe('Consentimento');
    expect(consentLocale('pt-BR', shown, english)).toBe('pt-BR');
  });
});

describe('reading the check', () => {
  it('reads a full answer, keeping only a web policy link', () => {
    expect(readBiometricConsentCheck(SHOW)).toEqual({ ...SHOW });
    expect(readBiometricConsentCheck({ ...SHOW, policyUrl: 'javascript:alert(1)' })?.policyUrl).toBeNull();
    expect(readBiometricConsentCheck({ show: false, status: null, trigger: null, policyUrl: null, retentionMonths: null }))
      .toEqual({ show: false, status: null, trigger: null, policyUrl: null, retentionMonths: null });
  });

  it('is no answer without a boolean show', () => {
    expect(readBiometricConsentCheck(null)).toBeNull();
    expect(readBiometricConsentCheck({ show: 'true' })).toBeNull();
  });

  it('describes the ID with the back side first', () => {
    expect(consentDocumentOf({ country: 'us', idType: 'drivers-license', front: 'm_front', back: 'm_back' })).toEqual({
      country: 'US',
      idType: 'drivers-license',
      mediaId: 'm_back',
    });
    expect(consentDocumentOf({ country: 'US', front: 'm_front', back: null })?.mediaId).toBe('m_front');
    expect(consentDocumentOf({})).toBeUndefined();
  });

  it('calls the step a selfie only when the liveness check is off', () => {
    expect(biometricConsentStepOf({})).toBe('liveness');
    expect(biometricConsentStepOf({ enableLiveness: false })).toBe('selfie');
  });
});

describe('the check outcome', () => {
  const body = { sessionId: 'ses_1', step: 'liveness' as const };
  const run = (check: (b: unknown, signal: AbortSignal) => Promise<unknown>, timeoutMs?: number) => {
    const markDeclined = vi.fn();
    return { markDeclined, outcome: checkBiometricConsent(body, { check, markDeclined, timeoutMs }) };
  };

  it('asks only when the server says show', async () => {
    const check = vi.fn(async (_body: unknown) => SHOW);
    const { outcome } = run(check);
    await expect(outcome).resolves.toEqual({ kind: 'ask', check: SHOW });
    expect(check.mock.calls[0]?.[0]).toEqual(body);
    await expect(run(vi.fn(async () => ({ ...SHOW, show: false }))).outcome).resolves.toEqual({ kind: 'skip' });
  });

  it('carries on when the server is older, failing or slow', async () => {
    const missing = new VerificationApiError('Not found', 404);
    await expect(run(vi.fn(async () => Promise.reject(missing))).outcome).resolves.toEqual({ kind: 'skip' });
    await expect(run(vi.fn(async () => Promise.reject(new TypeError('Network request failed')))).outcome).resolves.toEqual({ kind: 'skip' });
    await expect(run(vi.fn(async () => 'not json')).outcome).resolves.toEqual({ kind: 'skip' });
    const never = vi.fn(() => new Promise(() => undefined));
    await expect(run(never, 5).outcome).resolves.toEqual({ kind: 'skip' });
  });

  it('ends the flow on a declined session', async () => {
    const { outcome, markDeclined } = run(vi.fn(async () => Promise.reject(declinedError())));
    await expect(outcome).resolves.toEqual({ kind: 'declined' });
    expect(markDeclined).toHaveBeenCalledWith({ message: 'Declined.', reasonCode: null, channel: null });
  });
});

describe('agreeing', () => {
  const body = { sessionId: 'ses_1', textVersion: '2026-12-11', text: 'x', locale: 'en', step: 'selfie' as const };

  it('continues only on a recorded agreement', async () => {
    const agree = vi.fn(async () => ({ status: 'given', givenAt: '2026-12-11T10:00:00.000Z' }));
    await expect(agreeToBiometricConsent(body, { agree, markDeclined: vi.fn() })).resolves.toBe('given');
    expect(agree).toHaveBeenCalledWith(body);
    const failing = vi.fn(async () => Promise.reject(new VerificationApiError('Server error', 500)));
    await expect(agreeToBiometricConsent(body, { agree: failing, markDeclined: vi.fn() })).resolves.toBe('failed');
  });

  it('ends the flow on a declined session', async () => {
    const markDeclined = vi.fn();
    const agree = vi.fn(async () => Promise.reject(declinedError()));
    await expect(agreeToBiometricConsent(body, { agree, markDeclined })).resolves.toBe('declined');
    expect(markDeclined).toHaveBeenCalledTimes(1);
  });

  it('is remembered for the flow and session, never asked twice', () => {
    const flow = {};
    expect(hasAgreedInFlow(flow, 'ses_1')).toBe(false);
    rememberAgreedInFlow(flow, 'ses_1');
    expect(hasAgreedInFlow(flow, 'ses_1')).toBe(true);
    expect(hasAgreedInFlow(flow, 'ses_2')).toBe(false);
    expect(hasAgreedInFlow({}, 'ses_1')).toBe(false);
  });
});

describe('the API calls', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const answer = (status: number, body: unknown) => {
    const mock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', mock);
    return mock;
  };

  it('posts the check with the step and the ID, on the flow key', async () => {
    const mock = answer(200, SHOW);
    const api = createVerificationApi('https://core.example.test', 'pk_test_example');
    const body = { sessionId: 'ses_1', step: 'liveness' as const, document: { country: 'US', idType: 'passport', mediaId: 'm_1' } };
    await expect(api.biometricConsentCheck(body)).resolves.toEqual(SHOW);
    const [url, init] = mock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://core.example.test/api/v1/biometric-consent/check');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual(body);
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer pk_test_example');
  });

  it('posts the agreement with the text shown, on a hosted session too', async () => {
    const mock = answer(200, { status: 'given', givenAt: '2026-12-11T10:00:00.000Z' });
    const api = createVerificationApi('https://core.example.test', 'hs_synthetic');
    const body = { textVersion: '2026-12-11', text: 'Consent', locale: 'en', step: 'selfie' as const };
    await api.biometricConsentAgree(body);
    const [url, init] = mock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://core.example.test/api/v1/biometric-consent/agree');
    expect(JSON.parse(String(init.body))).toEqual(body);
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer hs_synthetic');
  });

  it('throws an older server\'s 404, which the check reads as do not ask', async () => {
    answer(404, { error: 'not_found' });
    const api = createVerificationApi('https://core.example.test', 'pk_test_example');
    const outcome = await checkBiometricConsent(
      { step: 'liveness' },
      { check: (b, signal) => api.biometricConsentCheck(b, signal), markDeclined: vi.fn() },
    );
    expect(outcome).toEqual({ kind: 'skip' });
  });
});
