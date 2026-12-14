// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { codeSent, ok, refused, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';
import { getStepLog, recordStep, resetStepLog } from '../lib/step-log';

// A phone step with no session (4.9.0, Core PR #873): Core answers the send
// that creates the code with `resendToken` and no `delivery`. The step enters
// the engine as a session's step does (delivery status, resend, "Text me
// instead"), sends the bearer as `resendToken` on a resend and in
// `X-Toden-Challenge-Token` on a status read, and keeps it in memory only.

let step: PhoneStep | null = null;
afterEach(() => step?.unmount());
beforeEach(() => {
  resetStepLog();
  recordStep('phone-verification');
});

const TOKEN = 'rt_Q2hhbGxlbmdlQmVhcmVyMDE';
const OTHER_TOKEN = 'rt_U2Vjb25kQmVhcmVyVG9rZW4';
const HEADER = 'X-Toden-Challenge-Token';
const OPT_IN = { channels: ['sms', 'whatsapp'] as Array<'sms' | 'whatsapp'>, servedName: 'Acme Bank' };

/** A sessionless send's answer: today's four fields and, from the send that created the code, its bearer. */
const sessionlessSent = (opts: { challengeId?: string; token?: string | null; deliveryChannel?: string } = {}) => {
  const { challengeId = 'c1', token = TOKEN, deliveryChannel = 'sms' } = opts;
  return ok({ challengeId, expiresAt: '2026-11-17T10:10:00.000Z', deliveryChannel, codeLength: 6, ...(token ? { resendToken: token } : {}) });
};
const delivered = (status: string, resendAt: string | null, challengeId = 'c1', deliveryChannel = 'sms') => ok({
  challengeId, verified: false, expiresAt: '2026-11-17T10:10:00.000Z', deliveryChannel,
  delivery: { status, sendCount: 1, resendAvailableAt: resendAt }, resendAvailableAt: resendAt,
});
const of = (s: PhoneStep, path: string) => s.requests.filter((r) => r.path === path);

describe('a sessionless phone code with a bearer', () => {
  it('enters the engine, reads delivery with the bearer in the header, and resends with it in the body', async () => {
    const s = (step = renderPhoneStep());
    s.script('/contact/send', sessionlessSent());
    s.script('/contact/status', delivered('accepted', '2026-11-17T10:00:30.000Z'));
    s.script('/contact/resend', codeSent({ status: 'pending', resendAt: '2026-11-17T10:01:30.000Z' }));
    await s.sendCode();
    await s.advance(150);
    expect([s.statusText(), s.button(/^Resend code$/)?.getAttribute('aria-disabled')]).toEqual(['', 'true']);
    await s.advance(2850);
    const [status] = of(s, '/contact/status');
    expect(status!.headers.get(HEADER)).toBe(TOKEN);
    expect(status!.url).toBe('https://core.example.test/api/v1/contact/challenges/c1');
    // The happy path has no line (owner, 2026-12-10).
    expect(s.statusText()).toBe('');
    await s.advance(30_000);
    await s.click(s.button(/^Resend code$/));
    expect(of(s, '/contact/resend')[0]!.body).toEqual({
      challengeId: 'c1', clientRequestId: expect.any(String), resendToken: TOKEN, codeLength: 6,
    });
    expect(of(s, '/contact/send')).toHaveLength(1);
  });

  it('"Get it by SMS" on a WhatsApp code is a resend with switchTo sms and the bearer', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', sessionlessSent({ deliveryChannel: 'whatsapp' }));
    s.script('/contact/status', delivered('accepted', '2026-11-17T10:00:30.000Z', 'c1', 'whatsapp'));
    s.script('/contact/resend', codeSent({ deliveryChannel: 'sms', resendAt: '2026-11-17T10:01:30.000Z' }));
    await s.choose('whatsapp');
    await s.advance(3000);
    await s.advance(30_000);
    await s.click(s.button(/^Get it by SMS$/));
    expect(of(s, '/contact/resend')[0]!.body).toEqual({
      challengeId: 'c1', switchTo: 'sms', clientRequestId: expect.any(String), resendToken: TOKEN, codeLength: 6,
    });
    expect(of(s, '/contact/send')).toHaveLength(1);
  });

  it('never writes the bearer to the console, storage, the journey or the screen', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
    const stored = vi.spyOn(Storage.prototype, 'setItem');
    const s = (step = renderPhoneStep());
    s.script('/contact/send', sessionlessSent());
    s.script('/contact/status', delivered('pending', '2026-11-17T10:00:30.000Z'), delivered('accepted', '2026-11-17T10:00:30.000Z'));
    s.script('/contact/resend', refused(429, { error: 'resend_too_soon' }), codeSent({ resendAt: '2026-11-17T10:01:30.000Z' }));
    await s.sendCode();
    await s.advance(6000);
    await s.advance(30_000);
    await s.click(s.button(/^Resend code$/));
    await s.advance(10_000);
    await s.click(s.button(/^Resend code$/));
    expect(of(s, '/contact/resend').every((r) => r.body!.resendToken === TOKEN)).toBe(true);
    const written = [
      ...spies.flatMap((spy) => spy.mock.calls), ...stored.mock.calls, getStepLog(), s.host.innerHTML,
    ];
    expect(JSON.stringify(written)).not.toContain(TOKEN);
    spies.forEach((spy) => spy.mockRestore());
    stored.mockRestore();
  });

  it('keeps the bearer through Core\'s repeat of the send, which hands out none', async () => {
    const s = (step = renderPhoneStep());
    s.script('/contact/send', sessionlessSent(), sessionlessSent({ token: null }));
    s.script('/contact/status', refused(503, { error: 'engine_unavailable' }), delivered('accepted', '2026-11-17T10:00:30.000Z'));
    await s.sendCode();
    await s.advance(3000);
    // The status line read "not confirmed"; a send of the same number answers the same code.
    await s.click(s.button(/^Resend code$/));
    expect(of(s, '/contact/send')).toHaveLength(1);
    await s.advance(3000);
    for (const r of of(s, '/contact/status')) expect(r.headers.get(HEADER)).toBe(TOKEN);
  });

  it('drops the bearer on a new send: the next code\'s status read carries only its own', async () => {
    const s = (step = renderPhoneStep());
    s.script('/contact/send', sessionlessSent(), sessionlessSent({ challengeId: 'c2', token: OTHER_TOKEN }));
    s.script('/contact/status', delivered('failed', null), delivered('pending', '2026-11-17T10:01:00.000Z', 'c2'));
    await s.sendCode();
    await s.advance(3000);
    // c1 failed and Core sends no further code for it: the main button sends a new one.
    expect(s.primary().textContent).toBe('Send a new code');
    await s.click(s.primary());
    await s.advance(3000);
    const statuses = of(s, '/contact/status');
    expect(statuses.map((r) => [r.url.split('/').at(-1), r.headers.get(HEADER)])).toEqual([['c1', TOKEN], ['c2', OTHER_TOKEN]]);
  });

  it('a send with no bearer stays 4.7.0\'s: no status read, and the Resend link sends again', async () => {
    const s = (step = renderPhoneStep());
    s.script('/contact/send', sessionlessSent({ token: null }), sessionlessSent({ challengeId: 'c2', token: null }));
    await s.sendCode();
    await s.advance(30_000);
    await s.click(s.button(/^Resend code$/));
    expect(s.paths()).toEqual(['/contact/send', '/contact/send']);
    expect(s.requests.every((r) => r.headers.get(HEADER) === null && !('resendToken' in (r.body ?? {})))).toBe(true);
  });
});

describe('Core refuses the bearer (404 feature_unavailable)', () => {
  it('a status read stops quietly; the next resend falls back to today\'s send, which drops the bearer', async () => {
    const s = (step = renderPhoneStep());
    s.script('/contact/send', sessionlessSent(), sessionlessSent({ challengeId: 'c2', token: null }));
    s.script('/contact/status', refused(404, { error: 'feature_unavailable' }));
    s.script('/contact/resend', refused(404, { error: 'feature_unavailable' }));
    await s.sendCode();
    await s.advance(3000);
    expect(s.alertText()).toBeNull();
    await s.click(s.button(/^Resend code$/));
    expect(s.paths()).toEqual(['/contact/send', '/contact/status', '/contact/resend', '/contact/send']);
    expect(of(s, '/contact/send')[1]!.headers.get(HEADER)).toBeNull();
    await s.advance(60_000);
    expect(s.paths()).toHaveLength(4);
    expect([s.statusText(), s.alertText()]).toEqual([null, null]);
    expect(s.codeField().disabled).toBe(false);
  });
});
