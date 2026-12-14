// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, refused, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// A check's answer belongs to the code it checked (round 4, decision 1:
// M5-QA3-01, M5-SEC-13), and the step decides engine mode when the answer
// lands, not when the check started (M5-QA3-05). Driven through the real hook.

let step: PhoneStep | null = null;
afterEach(() => step?.unmount());

const READY = '2026-11-17T10:00:00.000Z';
const IN_30S = '2026-11-17T10:00:30.000Z';
const usedUp = refused(400, { error: 'invalid_code', attemptsRemaining: 0 });

/** A code on screen, a resend in flight, and a check of the old code held open beside it. */
async function checkBesideResend() {
  const s = (step = renderPhoneStep());
  s.script('/contact/send', codeSent({ status: 'failed', resendAt: READY }));
  await s.sendCode();
  const answerResend = s.hold('/contact/resend');
  await s.click(s.button(/^Resend code$/));
  const answerCheck = s.hold('/contact/check');
  await s.type('123456');
  return { s, answerResend, answerCheck };
}

describe('a used-up answer for an older code (decision 1)', () => {
  it('does not lock the resent code: the field stays open and empty, with the "no longer valid" alert', async () => {
    const { s, answerResend, answerCheck } = await checkBesideResend();
    await answerResend(codeSent({ status: 'pending', resendAt: IN_30S }));
    await s.setValue(s.codeField(), '98');
    await answerCheck(usedUp);
    expect([s.codeField().disabled, s.codeField().value, s.primary().textContent])
      .toEqual([false, '', 'Verify code']);
    expect(s.alertText()).toBe('This code is no longer valid. Request a new one.');
  });

  it('the resent code is then checked as normal', async () => {
    const { s, answerResend, answerCheck } = await checkBesideResend();
    await answerResend(codeSent({ status: 'accepted', resendAt: IN_30S }));
    await answerCheck(usedUp);
    s.script('/contact/check', refused(400, { error: 'invalid_code', attemptsRemaining: 2 }));
    await s.type('654321');
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/check', '/contact/check']);
  });
});

describe('a used-up answer for the code on screen (decision 1, unchanged)', () => {
  it('locks the field and says the attempts ran out', async () => {
    const { s, answerResend, answerCheck } = await checkBesideResend();
    await answerResend(refused(429, { error: 'resend_too_soon', resendAvailableAt: IN_30S }));
    await answerCheck(usedUp);
    expect([s.codeField().disabled, s.primary().textContent]).toEqual([true, 'Send a new code']);
    expect(s.alertText()).toBe('Too many incorrect attempts. Request a new code.');
  });
});

describe('engine mode is read when the check answers (QA3-05)', () => {
  it('a resend 404 during the check leaves 4.5.0\'s lock on a used-up code, even when the fallback send fails', async () => {
    const { s, answerResend, answerCheck } = await checkBesideResend();
    await answerResend(refused(404, { error: 'feature_unavailable' }));
    // No answer scripted for the fallback /contact/send: it fails as a network error.
    await answerCheck(usedUp);
    await s.advance(100);
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/check', '/contact/send']);
    expect([s.statusText(), s.codeField().disabled, s.primary().textContent]).toEqual([null, true, 'Send a new code']);
  });
});
