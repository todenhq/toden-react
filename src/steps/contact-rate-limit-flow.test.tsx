// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, refused, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// A send limit on the phone step, rendered for real: the alert says why, a
// known wait counts down while Send waits, and the step comes back when it
// is over (owner request, 2026-12-10; lib/contact-rate-limit.ts).

let step: PhoneStep | null = null;
const render = (...args: Parameters<typeof renderPhoneStep>) => (step = renderPhoneStep(...args));
afterEach(() => step?.unmount());

const send = () => step!.button(/^Send code$/) as HTMLButtonElement;
const shown = () => step!.host.querySelector('[role="alert"] span[aria-hidden="true"]')?.textContent ?? null;

describe('a send limit with a known wait', () => {
  it('counts down, holds Send, and lets the person send again when it is over', async () => {
    const s = render();
    s.script('/contact/send', refused(429, { error: 'send_rate_limited', reason: 'destination_limit', retryAfterSeconds: 3 }), codeSent());
    await s.sendCode();
    expect(shown()).toBe('A code was just sent to this number. You can ask for a new one in 3 seconds.');
    // Heard once, as first shown: the ticking words are hidden from screen readers.
    expect(s.host.querySelector('[role="alert"] .sr-only')?.textContent).toBe(
      'A code was just sent to this number. You can ask for a new one in 3 seconds.',
    );
    expect(send().disabled).toBe(true);
    await s.advance(2_000);
    expect(shown()).toBe('A code was just sent to this number. You can ask for a new one in 1 second.');
    await s.click(send());
    expect(s.paths()).toEqual(['/contact/send']);
    await s.advance(1_000);
    expect(s.alertText()).toBeNull();
    expect(send().disabled).toBe(false);
    await s.click(send());
    expect(s.paths()).toEqual(['/contact/send', '/contact/send']);
  });

  it('reads minutes from Retry-After when the body names no wait', async () => {
    const s = render();
    s.script('/contact/send', refused(429, { error: 'send_rate_limited', retryAfterSeconds: 120 }));
    await s.sendCode();
    expect(shown()).toBe('A code was just sent to this number. You can ask for a new one in 2 minutes.');
  });
});

describe('a send limit without a known wait', () => {
  it.each([
    ['destination_limit', 'This number has had several codes recently. Please wait a few minutes and try again.'],
    ['org_limit', "We can't send a code right now. Please try again in a few minutes."],
    [null, "We can't send a code right now. Please wait a moment and try again."],
  ])('%s', async (reason, text) => {
    const s = render();
    s.script('/contact/send', refused(429, { error: 'send_rate_limited', ...(reason ? { reason } : {}) }));
    await s.sendCode();
    expect(s.alertText()).toBe(text);
    expect(send().disabled).toBe(false);
  });

  it('names the organisation when the verification has had all its codes', async () => {
    const s = render({ servedName: 'Acme Bank' });
    s.script('/contact/send', refused(429, { error: 'send_rate_limited', reason: 'session_number_limit' }));
    await s.sendCode();
    expect(s.alertText()).toBe("You've reached the number of codes for this verification. Please start again or contact Acme Bank.");
  });
});
