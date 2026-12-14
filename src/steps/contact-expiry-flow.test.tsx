// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// One timer on the code screen (owner, 2026-12-10): the resend countdown only.
// The code's expiry still applies; when it passes, one line says so, once,
// and Resend is open. Nothing on the happy path: no "Code sent".

let step: PhoneStep | null = null;
afterEach(() => step?.unmount());

const EXPIRED = 'This code has expired. Send a new one.';

describe('the code screen timers', () => {
  it('shows the resend countdown and no expiry timer, and says nothing while all is well', async () => {
    const s = (step = renderPhoneStep());
    s.script('/contact/send', codeSent());
    await s.sendCode();
    await s.advance(1_000);
    expect(s.host.textContent).toContain('Resend code in 0:29');
    expect(s.host.textContent).not.toContain('expires in');
    expect(s.statusText()).toBe('');
  });

  it('says the code has expired when it does, with nothing else ticking, and opens Resend', async () => {
    const s = (step = renderPhoneStep());
    s.script('/contact/send', codeSent());
    await s.sendCode();
    await s.advance(599_000);
    expect(s.statusText()).toBe('');
    await s.advance(1_100);
    expect(s.statusText()).toBe(EXPIRED);
    expect(s.button(/^Resend code$/)?.getAttribute('aria-disabled')).toBeNull();
  });
});
