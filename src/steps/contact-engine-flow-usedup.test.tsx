// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, refused, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// In engine mode the engine owns the used-up lock; the 4.5.0 flag the legacy
// panel reads ends cleared after a used-up answer for the current code, so
// nothing reads it on the engine screen, and the same in all three SDKs
// (round 5, decision 9, QA4-07). Seen through the fallback: when Core then
// says resend is unavailable (404) and the fallback send is refused, the
// step is back on 4.5.0's rules with the flag cleared.

let step: PhoneStep | null = null;
afterEach(() => step?.unmount());

const READY = '2026-11-17T10:00:00.000Z';
const usedUp = refused(400, { error: 'invalid_code', attemptsRemaining: 0 });

describe('a used-up code in engine mode, then the legacy fallback is refused (QA4-07)', () => {
  it('leaves the legacy used-up flag cleared: an open field and "Verify code"', async () => {
    const s = (step = renderPhoneStep());
    s.script('/contact/send', codeSent({ resendAt: READY }), refused(429, { error: 'rate_limited' }));
    s.script('/contact/check', usedUp);
    s.script('/contact/resend', refused(404, { error: 'feature_unavailable' }));
    await s.sendCode();
    await s.type('000001');
    expect(s.codeField().disabled).toBe(true);
    expect(s.primary().textContent).toBe('Send a new code');
    await s.click(s.primary());
    expect(s.paths()).toEqual(['/contact/send', '/contact/check', '/contact/resend', '/contact/send']);
    expect(s.codeField().disabled).toBe(false);
    expect(s.codeField().value).toBe('');
    expect(s.primary().textContent).toBe('Verify code');
  });
});
