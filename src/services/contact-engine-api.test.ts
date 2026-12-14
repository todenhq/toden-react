import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVerificationApi, VerificationApiError } from './api';
import { answerFromSendError, ENGINE_CALL_TIMEOUT_MS } from './contact-engine-api';

afterEach(() => {
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

const api = () => createVerificationApi('https://core.example.test', 'pk_test_example');

describe('contactResend', () => {
  it('posts the challenge, session and request id with the SDK headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ challengeId: 'c1', delivery: { status: 'pending', sendCount: 2 } }));
    vi.stubGlobal('fetch', fetchMock);
    const answer = await api().contactResend({ challengeId: 'c1', sessionId: 's1', clientRequestId: 'req_00000001' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://core.example.test/api/v1/contact/resend');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ challengeId: 'c1', sessionId: 's1', clientRequestId: 'req_00000001' });
    const headers = new Headers(init.headers);
    expect(headers.get('Authorization')).toBe('Bearer pk_test_example');
    expect(headers.get('X-SDK-Version')).toBeTruthy();
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(answer).toMatchObject({ kind: 'http', status: 200, error: null, body: { challengeId: 'c1' } });
  });

  it('posts a sessionless code\'s bearer and length in the body, with switchTo', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ challengeId: 'c1', delivery: { status: 'pending', sendCount: 2 } }));
    vi.stubGlobal('fetch', fetchMock);
    await api().contactResend({
      challengeId: 'c1', clientRequestId: 'req_00000001', switchTo: 'sms', resendToken: 'rt_Q2hhbGxlbmdlQmVhcmVyMDE', codeLength: 6,
    });
    const init = (fetchMock.mock.calls[0] as [string, RequestInit])[1];
    expect(JSON.parse(String(init.body))).toEqual({
      challengeId: 'c1', clientRequestId: 'req_00000001', switchTo: 'sms', resendToken: 'rt_Q2hhbGxlbmdlQmVhcmVyMDE', codeLength: 6,
    });
    expect(new Headers(init.headers).has('X-Toden-Challenge-Token')).toBe(false);
  });

  it('resolves a refusal with its status, body, headers and error instead of throwing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(
      { error: 'engine_unavailable', message: 'Phone codes are briefly unavailable. Try again in a moment.' },
      503,
      { Date: 'Tue, 17 Nov 2026 10:00:20 GMT', 'RETRY-AFTER': '5' },
    )));
    const before = Date.now();
    const answer = await api().contactResend({ challengeId: 'c1', clientRequestId: 'req_00000001' });
    expect(answer.kind).toBe('http');
    if (answer.kind !== 'http') return;
    expect(answer.status).toBe(503);
    expect(answer.body).toMatchObject({ error: 'engine_unavailable' });
    expect(answer.clock).toMatchObject({ date: 'Tue, 17 Nov 2026 10:00:20 GMT', retryAfter: '5' });
    expect(answer.clock.receivedAtMs).toBeGreaterThanOrEqual(before);
    expect(answer.error).toBeInstanceOf(VerificationApiError);
  });

  it('keeps a body-less gateway answer without an error code', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 500 })));
    const answer = await api().contactResend({ challengeId: 'c1', clientRequestId: 'req_00000001' });
    expect(answer).toMatchObject({ kind: 'http', status: 500, body: {} });
  });

  it('rejects when no HTTP answer arrived', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(api().contactResend({ challengeId: 'c1', clientRequestId: 'req_00000001' })).rejects.toBeInstanceOf(TypeError);
  });
});

describe('a stalled connection (M5-SEC-04)', () => {
  /** A fetch that never answers, and gives up only when its signal aborts. */
  const stalled = () => vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')));
  }));

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['resend', () => api().contactResend({ challengeId: 'c1', clientRequestId: 'req_00000001' })],
    ['status', () => api().contactChallengeStatus('c1', 's1')],
  ] as const)('gives up on a %s call with no answer after 15 s, so the driver treats it as lost', async (_name, call) => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', stalled());
    let outcome = 'pending';
    call().then(() => { outcome = 'resolved'; }, () => { outcome = 'rejected'; });
    await vi.advanceTimersByTimeAsync(ENGINE_CALL_TIMEOUT_MS - 1);
    expect(outcome).toBe('pending');
    await vi.advanceTimersByTimeAsync(1);
    expect(outcome).toBe('rejected');
    expect(ENGINE_CALL_TIMEOUT_MS).toBe(15_000);
  });

  it('leaves no timer behind once Core answered', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ challengeId: 'c1', delivery: { status: 'pending' } })));
    await api().contactChallengeStatus('c1');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('contactChallengeStatus', () => {
  it('gets the encoded challenge with the session as a query', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ challengeId: 'chal/x', verified: false, delivery: { status: 'accepted' } }));
    vi.stubGlobal('fetch', fetchMock);
    await api().contactChallengeStatus('chal/x', 's');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://core.example.test/api/v1/contact/challenges/chal%2Fx?sessionId=s');
    expect(init.method).toBe('GET');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer pk_test_example');
  });

  it('carries a sessionless code\'s bearer in X-Toden-Challenge-Token, never in the URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ challengeId: 'c1', verified: false, delivery: { status: 'pending' } }));
    vi.stubGlobal('fetch', fetchMock);
    await api().contactChallengeStatus('c1', undefined, 'rt_Q2hhbGxlbmdlQmVhcmVyMDE');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://core.example.test/api/v1/contact/challenges/c1');
    const headers = new Headers(init.headers);
    expect(headers.get('X-Toden-Challenge-Token')).toBe('rt_Q2hhbGxlbmdlQmVhcmVyMDE');
    expect(headers.get('Authorization')).toBe('Bearer pk_test_example');
  });

  it('sends no bearer header without one', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ challengeId: 'c1', verified: false, delivery: { status: 'pending' } }));
    vi.stubGlobal('fetch', fetchMock);
    await api().contactChallengeStatus('c1', 's1');
    expect(new Headers((fetchMock.mock.calls[0] as [string, RequestInit])[1].headers).has('X-Toden-Challenge-Token')).toBe(false);
  });

  it('omits the session when the flow has none', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ error: 'feature_unavailable' }, 404));
    vi.stubGlobal('fetch', fetchMock);
    const answer = await api().contactChallengeStatus('c1');
    expect(fetchMock.mock.calls[0]![0]).toBe('https://core.example.test/api/v1/contact/challenges/c1');
    expect(answer).toMatchObject({ kind: 'http', status: 404, body: { error: 'feature_unavailable' } });
  });
});

describe('answerFromSendError', () => {
  it('turns a thrown refusal into an answer with its body', () => {
    const err = new VerificationApiError('send_failed', 502, 'send_failed', { error: 'send_failed', challengeId: 'c1' });
    expect(answerFromSendError(err, 7)).toMatchObject({ kind: 'http', status: 502, body: { challengeId: 'c1' }, error: err });
  });

  it('turns anything else into a transport answer', () => {
    const err = new TypeError('Failed to fetch');
    expect(answerFromSendError(err, 7)).toEqual({ kind: 'transport', clock: { date: null, retryAfter: null, receivedAtMs: 7 }, error: err });
  });
});
