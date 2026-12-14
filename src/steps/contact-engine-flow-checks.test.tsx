// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, ok, refused, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// A code entered while a resend is out, through the real hook (round 3,
// decision 3; review M5-SEC-10, M5-QA2-05). The check runs at once, from the
// last digit or from "Verify code". A send the engine asks for meanwhile (404
// `feature_unavailable`, 410) waits for that check and runs once after it, and
// never after a check that verified the code: that would be a paid message
// nobody needs. It waits 15 s at most, then is dropped and the person taps the
// way on that the answer left on screen (round 4, decision 3, M5-SEC-14).

let step: PhoneStep | null = null;
afterEach(() => step?.unmount());

const READY = '2026-11-17T10:00:00.000Z';

async function resendInFlight() {
  const s = (step = renderPhoneStep());
  s.script('/contact/send', codeSent({ status: 'failed', resendAt: READY }));
  await s.sendCode();
  const answerResend = s.hold('/contact/resend');
  await s.click(s.button(/^Resend code$/));
  return { s, answerResend };
}

describe('a check while a resend is in flight', () => {
  it('the last digit checks the code: exactly one /contact/check', async () => {
    const { s, answerResend } = await resendInFlight();
    s.script('/contact/check', refused(400, { error: 'invalid_code', attemptsRemaining: 2 }));
    expect(s.codeField().disabled).toBe(false);
    await s.type('123456');
    await answerResend(codeSent({ resendAt: '2026-11-17T10:00:30.000Z' }));
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/check']);
  });

  it('"Verify code" stays live and checks the code', async () => {
    const { s, answerResend } = await resendInFlight();
    s.script('/contact/check', ok({ verified: true, token: 'proof' }));
    await s.setValue(s.codeField(), '12345');
    expect(s.primary().disabled).toBe(false);
    await s.click(s.primary());
    await answerResend(codeSent({ resendAt: '2026-11-17T10:00:30.000Z' }));
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/check']);
  });
});

describe('a send the engine asks for while a check is out', () => {
  it.each([
    ['410 challenge_expired', refused(410, { error: 'challenge_expired' })],
    ['404 feature_unavailable', refused(404, { error: 'feature_unavailable' })],
  ])('after a %s, runs once the check answered wrong', async (_case, answer) => {
    const { s, answerResend } = await resendInFlight();
    const answerCheck = s.hold('/contact/check');
    await s.type('123456');
    await answerResend(answer);
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/check']);
    s.script('/contact/send', codeSent({ challengeId: 'c2' }));
    await answerCheck(refused(400, { error: 'invalid_code', attemptsRemaining: 2 }));
    await s.advance(100);
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/check', '/contact/send']);
  });

  it.each([
    ['410 challenge_expired', refused(410, { error: 'challenge_expired' })],
    ['404 feature_unavailable', refused(404, { error: 'feature_unavailable' })],
  ])('after a %s, never runs once the check verified the code', async (_case, answer) => {
    const { s, answerResend } = await resendInFlight();
    const answerCheck = s.hold('/contact/check');
    await s.type('123456');
    await answerResend(answer);
    s.script('/contact/send', codeSent({ challengeId: 'c2' }));
    await answerCheck(ok({ verified: true, token: 'proof' }));
    await s.advance(5_000);
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/check']);
  });

  it('never runs once the check ended the session (409 session_declined)', async () => {
    const { s, answerResend } = await resendInFlight();
    const answerCheck = s.hold('/contact/check');
    await s.type('123456');
    await answerResend(refused(410, { error: 'challenge_expired' }));
    s.script('/contact/send', codeSent({ challengeId: 'c2' }));
    await answerCheck(refused(409, {
      error: 'session_declined', reasonCode: 'contact_attempts_exceeded', message: 'This verification has ended.',
    }));
    await s.advance(5_000);
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/check']);
  });
});

describe('a send the engine queued behind a check that hangs (decision 3)', () => {
  it('after a 410, is dropped at 15 s; "Send a new code" is then the person\'s tap, and sends once', async () => {
    const { s, answerResend } = await resendInFlight();
    const answerCheck = s.hold('/contact/check');
    await s.type('123456');
    await answerResend(refused(410, { error: 'challenge_expired' }));
    await s.advance(15_000);
    expect(s.alertText()).toBe('This code has expired. Request a new one.');
    s.script('/contact/send', codeSent({ challengeId: 'c2' }));
    await answerCheck(refused(400, { error: 'invalid_code', attemptsRemaining: 2 }));
    await s.advance(30_000);
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/check']);
    expect([s.primary().textContent, s.primary().disabled]).toEqual(['Send a new code', false]);
    await s.click(s.primary());
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/check', '/contact/send']);
  });

  it('after a 404, is dropped at 15 s and leaves the 4.5.0 Resend link, with focus on the field (A11Y-05)', async () => {
    const { s, answerResend } = await resendInFlight();
    await act(async () => { s.button(/Resend code/)!.focus(); });
    const answerCheck = s.hold('/contact/check');
    await s.type('123456');
    await answerResend(refused(404, { error: 'feature_unavailable' }));
    await s.advance(15_000);
    await answerCheck(refused(400, { error: 'invalid_code', attemptsRemaining: 2 }));
    await s.advance(30_000);
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/check']);
    expect([s.statusText(), s.button(/^Resend code$/)?.disabled, s.primary().textContent]).toEqual([null, false, 'Verify code']);
    expect(document.activeElement).toBe(s.codeField());
  });
});
