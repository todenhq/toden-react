import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeClock } from '../__tests__/fake-clock';
import { defaultText } from '../i18n/translate';
import { createVerificationApi } from '../services/api';
import { answerFromSendBody } from '../services/contact-engine-api';
import { createContactEngineDriver } from './contact-engine-driver';
import { engineView } from './contact-engine-view';
import { contactCheckBody, contactSendBody } from './contact-request-bodies';

// Flag-OFF Core never sends `delivery`: 4.9.0 must make exactly the requests
// 4.5.0 made. Here the driver, the real api client over a mocked fetch and the
// request bodies; the same sequence through the rendered step and its hooks is
// steps/contact-engine-flow.test.tsx.

afterEach(() => vi.unstubAllGlobals());

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('flag-off parity', () => {
  it('send, resend, a wrong then a right code: the 4.5.0 request list, nothing else', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ challengeId: 'c1', expiresAt: '2026-11-17T10:05:00.000Z', deliveryChannel: 'sms' }))
      .mockResolvedValueOnce(json({ challengeId: 'c2', expiresAt: '2026-11-17T10:06:00.000Z', deliveryChannel: 'sms' }))
      .mockResolvedValueOnce(json({ error: 'invalid_code', attemptsRemaining: 2 }, 400))
      .mockResolvedValueOnce(json({ verified: true, token: 'proof' }));
    vi.stubGlobal('fetch', fetchMock);
    const api = createVerificationApi('https://core.example.test', 'pk_test_example');
    const clock = createFakeClock(Date.parse('2026-11-17T10:00:00.000Z'));
    const driver = createContactEngineDriver({
      api, sessionId: () => 's1', ctx: () => ({ previewMode: false, contactChannel: 'phone' }), isBusy: () => false,
      sendFresh: async () => undefined, endSession: () => false, clearCode: () => undefined, focusCode: () => undefined,
      setAlert: () => undefined, copy: () => ({ t: defaultText }), timers: clock.timers, now: clock.now,
    });
    const body = contactSendBody({ channel: 'phone', destination: '+2348031234567', configuredLength: 6, sessionId: 's1', maxAttempts: 3, via: 'sms' });
    const send = async () => driver.sendAnswered(answerFromSendBody(await api.contactSend(body), clock.now()));

    await send();
    // Today's Resend link: a fresh /contact/send with the same body.
    expect(engineView(driver.getSnapshot().state, { nowMs: clock.now() }).resendTap).toBe('legacySend');
    await driver.resend();
    await send();
    const challengeId = driver.getSnapshot().state.challengeId!;
    await api.contactCheck(contactCheckBody({ challengeId, code: '000001', sessionId: 's1', country: 'NG' })).catch(() => undefined);
    await api.contactCheck(contactCheckBody({ challengeId, code: '000000', sessionId: 's1', country: 'NG' }));
    await clock.advanceTo(clock.now() + 120_000);

    const calls = fetchMock.mock.calls as Array<[string, RequestInit]>;
    expect(calls.map(([url]) => url.replace('https://core.example.test/api/v1', ''))).toEqual([
      '/contact/send', '/contact/send', '/contact/check', '/contact/check',
    ]);
    const sent = calls.slice(0, 2).map(([, init]) => JSON.parse(String(init.body)));
    expect(sent[0]).toEqual({ channel: 'phone', destination: '+2348031234567', codeLength: 6, sessionId: 's1', maxAttempts: 3, via: 'sms' });
    expect(sent[1]).toEqual(sent[0]);
    expect(JSON.parse(String(calls[3]![1].body))).toEqual({ challengeId: 'c2', code: '000000', sessionId: 's1', country: 'NG' });
    expect(engineView(driver.getSnapshot().state, { nowMs: clock.now() }).statusKey).toBeNull();
  });

  it('builds the bodies 4.5.0 built', () => {
    expect(contactSendBody({ channel: 'email', destination: 'a@b.co', configuredLength: 6, via: 'sms' }))
      .toEqual({ channel: 'email', destination: 'a@b.co', codeLength: 6 });
    expect(contactSendBody({ channel: 'phone', destination: '+44', configuredLength: 4, sessionId: null, maxAttempts: null, via: 'whatsapp' }))
      .toEqual({ channel: 'phone', destination: '+44', codeLength: 4, via: 'whatsapp' });
    expect(contactCheckBody({ challengeId: 'c', code: '1234' })).toEqual({ challengeId: 'c', code: '1234' });
  });
});
