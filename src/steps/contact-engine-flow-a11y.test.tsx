// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, refused, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';
import { STATUS_REGION_SETTLE_MS } from './ContactDeliveryStatus';

// What a screen reader or keyboard user meets on the engine screen, rendered
// for real (design 5.4; review A2, A5, A11, M5R2-03, M5R2-07, M5R2-08).

let step: PhoneStep | null = null;
const render = (...args: Parameters<typeof renderPhoneStep>) => (step = renderPhoneStep(...args));
afterEach(() => step?.unmount());

const READY = '2026-11-17T10:00:00.000Z';
const IN_30S = '2026-11-17T10:00:30.000Z';
const usedUp = refused(400, { error: 'invalid_code', attemptsRemaining: 0 });
const focus = async (el: HTMLElement | null | undefined) => { await act(async () => { el?.focus(); }); };

describe('the delivery status region', () => {
  // The happy path has no line (owner, 2026-12-10), so these use a line that still shows.
  const MAY_ARRIVE = 'Your code may still arrive. Enter it when it does, or resend the code.';

  it('fills a moment after it mounts, and errors are alerts', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ status: 'unknown', resendAt: READY }));
    s.script('/contact/resend', refused(503, { error: 'engine_unavailable' }));
    await s.sendCode();
    const region = s.host.querySelector('[role="status"][aria-atomic="true"]')!;
    expect([region.getAttribute('aria-live'), s.statusText()]).toEqual(['polite', '']);
    // Literal times, so a settle of 0 ms fails here (fake timers hold even a 0 ms timeout until advanced; QA3-04).
    await s.advance(149);
    expect(s.statusText()).toBe('');
    await s.advance(1);
    expect(s.statusText()).toBe(MAY_ARRIVE);
    expect(STATUS_REGION_SETTLE_MS).toBe(150);
    await s.click(s.button(/^Resend code$/));
    expect(s.alertText()).toBe('Phone codes are briefly unavailable. Try again in a moment.');
  });

  it('announces a resent code again although the words are the same (M5R2-03)', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ status: 'unknown', resendAt: READY }));
    s.script('/contact/resend', codeSent({ status: 'unknown', resendAt: IN_30S }));
    await s.sendCode();
    await s.advance(STATUS_REGION_SETTLE_MS);
    expect(s.statusText()).toBe(MAY_ARRIVE);
    await s.click(s.button(/^Resend code$/));
    expect(s.statusText()).toBe('');
    await s.advance(STATUS_REGION_SETTLE_MS);
    expect(s.statusText()).toBe(MAY_ARRIVE);
  });

  it('keeps its words through a poll and a replayed send that change nothing', async () => {
    // WhatsApp needs a press of "Send code on WhatsApp", the opt-in.
    const s = render({ channels: ['sms', 'whatsapp'], servedName: 'Acme Bank' });
    s.script('/contact/send', codeSent({ status: 'unknown', resendAt: READY }), codeSent({ status: 'unknown', resendAt: READY }));
    s.script('/contact/status', codeSent({ status: 'unknown', resendAt: READY }));
    await s.choose('whatsapp');
    await s.advance(STATUS_REGION_SETTLE_MS);
    await s.advance(3_000);
    expect(s.paths()).toEqual(['/contact/send', '/contact/status']);
    expect(s.statusText()).toBe(MAY_ARRIVE);
    await s.click(s.button(/^Send code on WhatsApp$/));
    expect(s.paths()).toEqual(['/contact/send', '/contact/status', '/contact/send']);
    expect(s.statusText()).toBe(MAY_ARRIVE);
  });
});

describe('a control waiting to be used (M5R2-08, round 4 A11Y-02)', () => {
  /** The resend control's visible words and its accessible name. */
  const resendControl = (s: PhoneStep) => {
    const control = s.$('button[aria-disabled="true"]:not([type="submit"])');
    return [control?.textContent, control?.getAttribute('aria-label')];
  };

  it('shows the label then the time, named by the label alone, the same name on every tick', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ resendAt: IN_30S }));
    await s.sendCode();
    await s.advance(5_000);
    expect(resendControl(s)).toEqual(['Resend code in 0:25', 'Resend code, not available yet']);
    await s.advance(1_000);
    expect(resendControl(s)).toEqual(['Resend code in 0:24', 'Resend code, not available yet']);
  });

  it('puts an organisation\'s own label in both the words and the name (label in name)', async () => {
    // "Resend code" is the one of the two an organisation can rename (i18n/customisable-identity.ts).
    const s = render({ texts: { en: { 'contact.code.resend': 'Send again' } } });
    s.script('/contact/send', codeSent({ resendAt: IN_30S }));
    s.script('/contact/check', usedUp);
    await s.sendCode();
    await s.advance(5_000);
    expect(resendControl(s)).toEqual(['Send again in 0:25', 'Send again, not available yet']);
    await s.advance(1_000);
    expect(resendControl(s)).toEqual(['Send again in 0:24', 'Send again, not available yet']);
    await s.type('000001');
    const primary = s.primary();
    expect([primary.textContent, primary.getAttribute('aria-label'), primary.getAttribute('aria-disabled')])
      .toEqual(['Send a new code', 'Send a new code, not available yet', 'true']);
  });
});

describe('focus when the resend control leaves (A5, M5R2-07)', () => {
  it('goes to the code field when it can take a code', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ resendAt: READY }));
    s.script('/contact/resend', refused(429, { error: 'resend_limit_reached' }));
    await s.sendCode();
    await focus(s.button(/^Resend code$/));
    await s.click(s.button(/^Resend code$/));
    expect(document.activeElement).toBe(s.codeField());
  });

  it('goes to the main button when the field is locked and the button can be used', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ resendAt: IN_30S }));
    s.script('/contact/check', usedUp);
    await s.sendCode();
    await s.type('000001');
    await focus(s.button(/^Resend code in/));
    await s.advance(31_000);
    expect(s.button(/^Resend code/)).toBeUndefined();
    expect(document.activeElement).toBe(s.primary());
  });

  it('goes to the step heading, never to a disabled button (R7 to R7a)', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ status: 'failed', resendAt: READY }));
    s.script('/contact/resend', refused(410, { error: 'challenge_expired' }));
    await s.sendCode();
    const freshSend = s.hold('/contact/send');
    await focus(s.button(/^Resend code$/));
    await s.click(s.button(/^Resend code$/));
    expect(s.primary().disabled).toBe(true);
    expect(document.activeElement).toBe(s.$('h2'));
    await freshSend(codeSent({ challengeId: 'c2', resendAt: IN_30S }));
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/send']);
  });
});
