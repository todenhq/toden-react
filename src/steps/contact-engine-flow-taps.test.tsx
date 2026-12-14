// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, refused, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// Two taps inside one task, through the real hook (round 5, decision 1,
// QA4-02 a and b). React has not re-rendered between the taps, so the button's
// own checks still read "idle": only the step's request gate stands between a
// double tap and two paid messages, or two checks of one code.

let step: PhoneStep | null = null;
afterEach(() => step?.unmount());

const READY = '2026-11-17T10:00:00.000Z';
const twice = (s: PhoneStep, el: HTMLElement | undefined | null) =>
  act(async () => {
    el?.click();
    el?.click();
    await s.flush();
  });

describe('two taps in one task', () => {
  it('on "Send code" post one /contact/send', async () => {
    const s = (step = renderPhoneStep());
    const answerSend = s.hold('/contact/send');
    await s.setValue(s.$<HTMLInputElement>('input[type="tel"]')!, '08031234567');
    await twice(s, s.button(/^Send code$/));
    expect(s.paths()).toEqual(['/contact/send']);
    await answerSend(codeSent({ resendAt: READY }));
    expect(s.paths()).toEqual(['/contact/send']);
  });

  it('on "Verify code" post one /contact/check for one code', async () => {
    const s = (step = renderPhoneStep());
    s.script('/contact/send', codeSent({ resendAt: READY }));
    await s.sendCode();
    const answerCheck = s.hold('/contact/check');
    await s.setValue(s.codeField(), '12345');
    await twice(s, s.primary());
    expect(s.paths()).toEqual(['/contact/send', '/contact/check']);
    await answerCheck(refused(400, { error: 'invalid_code', attemptsRemaining: 2 }));
    expect(s.paths()).toEqual(['/contact/send', '/contact/check']);
  });

  it('on "Resend code" post one /contact/resend', async () => {
    const s = (step = renderPhoneStep());
    s.script('/contact/send', codeSent({ status: 'failed', resendAt: READY }));
    await s.sendCode();
    const answerResend = s.hold('/contact/resend');
    await twice(s, s.button(/^Resend code$/));
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend']);
    await answerResend(codeSent({ resendAt: '2026-11-17T10:00:30.000Z' }));
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend']);
  });
});
