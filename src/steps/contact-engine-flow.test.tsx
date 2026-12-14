// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, ok, refused, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// The phone step driven for real, through useContactChallenge and
// useContactEngine (design 6.1, review M5-QA2-02 and A11): what a broken hook
// would do to the requests and the screen, flag-off Core first.

let step: PhoneStep | null = null;
const render = (...args: Parameters<typeof renderPhoneStep>) => (step = renderPhoneStep(...args));
afterEach(() => step?.unmount());

const SEND_BODY = { channel: 'phone', destination: '+2348031234567', codeLength: 6, maxAttempts: 3, via: 'sms' };
const wrongCode = (attemptsRemaining: number) => refused(400, { error: 'invalid_code', attemptsRemaining });

describe('flag-off Core (no delivery): 4.5.0 exactly', () => {
  it('send, the Resend link, a wrong then a right code make the 4.5.0 requests and nothing else', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ legacy: true }), codeSent({ challengeId: 'c2', legacy: true }));
    s.script('/contact/check', wrongCode(2), ok({ verified: true, token: 'proof' }));
    await s.sendCode();
    await s.click(s.button(/^Resend code$/));
    await s.type('000001');
    await s.type('000000');
    await s.advance(120_000);
    expect(s.paths()).toEqual(['/contact/send', '/contact/send', '/contact/check', '/contact/check']);
    expect(s.requests[0]!.body).toEqual(SEND_BODY);
    expect(s.requests[1]!.body).toEqual(SEND_BODY);
    expect(s.requests[3]!.body).toEqual({ challengeId: 'c2', code: '000000', country: 'NG' });
    expect(s.statusText()).toBeNull();
  });

  it('a used-up code locks the field and is never checked again (4.5.0 lock, W10)', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ legacy: true }));
    s.script('/contact/check', wrongCode(0));
    await s.sendCode();
    await s.type('000001');
    expect(s.codeField().disabled).toBe(true);
    expect(s.primary().textContent).toBe('Send a new code');
    await s.type('000002');
    await s.click(s.primary());
    expect(s.paths()).toEqual(['/contact/send', '/contact/check', '/contact/send']);
  });
});

describe('engine mode, a used-up code', () => {
  it('locks the field and the main button resends, once the cooldown allows it (W7, W8, W9)', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ resendAt: '2026-11-17T10:00:30.000Z' }));
    s.script('/contact/check', wrongCode(0));
    s.script('/contact/resend', codeSent({ status: 'accepted', resendAt: '2026-11-17T10:01:30.000Z' }));
    await s.sendCode();
    await s.type('000001');
    expect([s.codeField().disabled, s.primary().textContent]).toEqual([true, 'Send a new code']);
    expect(s.primary().getAttribute('aria-disabled')).toBe('true');
    await s.type('000002');
    await s.click(s.primary());
    expect(s.paths()).toEqual(['/contact/send', '/contact/check']);
    await s.advance(31_000);
    expect(s.primary().getAttribute('aria-disabled')).toBeNull();
    await s.click(s.primary());
    expect(s.paths()).toEqual(['/contact/send', '/contact/check', '/contact/resend']);
    expect([s.codeField().disabled, s.primary().textContent]).toEqual([false, 'Verify code']);
  });
});

describe('engine mode, the ways out of a code that did not arrive', () => {
  it('a resend 404 feature_unavailable sends the 4.5.0 way, with today\'s body, in the same tap', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ status: 'failed', resendAt: '2026-11-17T10:00:00.000Z' }), codeSent({ challengeId: 'c2', legacy: true }));
    s.script('/contact/resend', refused(404, { error: 'feature_unavailable' }));
    await s.sendCode();
    await act(async () => { s.button(/^Resend code$/)!.focus(); });
    await s.click(s.button(/^Resend code$/));
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/send']);
    expect(s.requests[2]!.body).toEqual(SEND_BODY);
    expect(s.statusText()).toBeNull();
    // The engine panel gave way to 4.5.0's: focus lands on the new code's field, not the page (A11Y-05).
    expect(document.activeElement).toBe(s.codeField());
  });

  it('a resend 404 whose fallback send fails still leaves focus on the field (A11Y-05)', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ status: 'failed', resendAt: '2026-11-17T10:00:00.000Z' }));
    s.script('/contact/resend', refused(404, { error: 'feature_unavailable' }));
    await s.sendCode();
    await act(async () => { s.button(/^Resend code$/)!.focus(); });
    await s.click(s.button(/^Resend code$/)); // no answer scripted: the fallback /contact/send fails
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/send']);
    expect(document.activeElement).toBe(s.codeField());
  });

  it('a 503 keeps the typed code and the challenge, and shows Core\'s message', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ status: 'failed', resendAt: '2026-11-17T10:00:00.000Z' }));
    s.script('/contact/resend', refused(503, { error: 'engine_unavailable', message: 'Codes are paused for a moment.' }));
    await s.sendCode();
    await s.setValue(s.codeField(), '123');
    await s.click(s.button(/^Resend code$/));
    expect([s.codeField().value, s.alertText()]).toEqual(['123', 'Codes are paused for a moment.']);
    expect(s.statusText()).not.toBeNull();
  });

  it('resendAvailableAt null shows no resend control and no countdown', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ resendAt: null }));
    await s.sendCode();
    await s.advance(200);
    expect(s.button(/Resend code/)).toBeUndefined();
    expect(s.host.textContent).not.toContain('Resend code in');
    // One timer at most: no expiry countdown either (owner, 2026-12-10).
    expect(s.host.textContent).not.toContain('expires in');
  });
});
