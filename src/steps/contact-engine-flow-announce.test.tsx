// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, refused, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// What the hidden polite announcer says (design 5.4): once, when a wait ends,
// words that name the control on screen (round 4, decision 4, A11Y-01); and
// once, when a note replaces the resend control (round 4, decision 6,
// A11Y-03), never as a second alert.

let step: PhoneStep | null = null;
const render = () => (step = renderPhoneStep());
afterEach(() => step?.unmount());

const READY = '2026-11-17T10:00:00.000Z';
const IN_30S = '2026-11-17T10:00:30.000Z';

/** Every change written into the announcer from now on, as the text it then held. */
function spoken(s: PhoneStep): string[] {
  const said: string[] = [];
  const node = s.announcer()!;
  new MutationObserver(() => said.push(node.textContent ?? '')).observe(node, { childList: true, characterData: true, subtree: true });
  return said;
}

describe('when the wait ends (decision 4)', () => {
  it('says the code can be resent when Resend is the control on screen', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ resendAt: IN_30S }));
    await s.sendCode();
    const said = spoken(s);
    await s.advance(31_000);
    expect(said).toEqual(['You can resend the code now.']);
  });

  it('says a new code can be sent when "Send a new code" is the only control (U1 to U2)', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ resendAt: IN_30S }));
    s.script('/contact/check', refused(400, { error: 'invalid_code', attemptsRemaining: 0 }));
    await s.sendCode();
    await s.type('000001');
    const said = spoken(s);
    await s.advance(31_000);
    expect(said).toEqual(['You can send a new code now.']);
    expect(s.primary().textContent).toBe('Send a new code');
  });
});

describe('a note in place of the resend control (decision 6)', () => {
  it.each([
    ['R10 resend_limit_reached', refused(429, { error: 'resend_limit_reached' }), 'No more codes can be sent. Enter the last code you received.'],
    ['R11 resend_paused', refused(429, { error: 'resend_paused' }), 'Codes cannot be resent right now. Enter the last code you received.'],
    ['R14b budget_exhausted', refused(429, { error: 'send_rate_limited', reason: 'budget_exhausted' }), 'Codes cannot be resent right now. Enter the last code you received.'],
  ])('%s: said once, politely, and never as an alert', async (_case, answer, note) => {
    const s = render();
    s.script('/contact/send', codeSent({ resendAt: READY }));
    s.script('/contact/resend', answer);
    await s.sendCode();
    const said = spoken(s);
    await s.click(s.button(/^Resend code$/));
    expect(said).toEqual([note]);
    expect(s.announcer()!.closest('[role="alert"], [aria-live="assertive"]')).toBeNull();
    expect(s.alertText()).toBeNull();
    await s.setValue(s.codeField(), '12');
    await s.advance(5_000);
    expect(said).toEqual([note]);
  });
});
