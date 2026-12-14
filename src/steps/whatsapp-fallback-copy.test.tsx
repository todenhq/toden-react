// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, ok, refused, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// What the phone step says about the channel around the WhatsApp choice: the
// entry screen's line names only the channels on offer (user, 2026-12-13), the
// code screen adds no line on the happy path (owner, 2026-12-10), and after Core
// texted the code by itself (its SMS fallback, seen by the status poll) the
// screen says so and offers only Resend. Also the refusals that are not the
// person's to fix: 402 and 422 with SMS on offer.

let step: PhoneStep | null = null;
afterEach(() => step?.unmount());

const OPT_IN = { channels: ['sms', 'whatsapp'] as Array<'sms' | 'whatsapp'>, servedName: 'Acme Bank' };
/** The line beside the hero: what the code is for, or on the code screen where to look. */
const description = (s: PhoneStep) => s.host.querySelector('h3 + p')?.textContent ?? '';
/** The code screen's card row: where the code went and how. */
const sentTo = (s: PhoneStep, how: string) => s.host.textContent?.includes(`+234 803 123 4567${how}`) ?? false;
const WILL_TEXT = "If it doesn't arrive on WhatsApp, we'll text it to you.";
const TEXTED = "We've sent your code by text message instead.";
const polled = (deliveryChannel: string, sendCount: number) => ok({
  challengeId: 'c1', verified: false, expiresAt: '2026-11-17T10:10:00.000Z', deliveryChannel,
  delivery: { status: 'accepted', sendCount, resendAvailableAt: '2026-11-17T10:00:30.000Z' },
  resendAvailableAt: '2026-11-17T10:00:30.000Z',
});

describe('the phone entry screen before a code is out', () => {
  it('titles the screen and names both channels when both are offered', () => {
    const s = (step = renderPhoneStep(OPT_IN));
    expect(s.host.querySelector('h3')?.textContent).toBe('Confirm your phone number');
    expect(description(s)).toBe("We'll send a code by WhatsApp or SMS to check it's yours.");
  });

  it('names WhatsApp alone when only WhatsApp is offered', () => {
    const s = (step = renderPhoneStep({ channels: ['whatsapp'] }));
    expect(description(s)).toBe("We'll send a code by WhatsApp to check it's yours.");
  });

  it('keeps saying SMS when only SMS is offered', () => {
    const s = (step = renderPhoneStep());
    expect(description(s)).toBe("We'll send a code by SMS to check it's yours.");
  });

  it('keeps its fixed line: the phone intro is not a text a workflow rewords', () => {
    const s = (step = renderPhoneStep({ texts: { en: { 'contact.phone.intro': 'A code is on its way.' } } }));
    expect(description(s)).toBe("We'll send a code by SMS to check it's yours.");
  });
});

describe('the SMS fallback on the code screen', () => {
  it('after a WhatsApp code, adds no line: no promise of a text and no "Code sent"', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp' }));
    await s.choose('whatsapp');
    await s.advance(1_000);
    expect(s.host.textContent).not.toContain(WILL_TEXT);
    expect(s.statusText()).toBe('');
  });

  it('says nothing of a text on a WhatsApp-only step', async () => {
    const s = (step = renderPhoneStep({ channels: ['whatsapp'], servedName: 'Acme Bank' }));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp' }));
    await s.choose('whatsapp');
    expect(s.host.textContent).not.toContain(WILL_TEXT);
  });

  it.each([
    ['one more code went out', polled('whatsapp', 2)],
    ['the poll names SMS', polled('sms', 2)],
  ])('when Core texted the code by itself (%s), says so, names SMS and drops "Get it by SMS"', async (_name, reply) => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp', status: 'unknown' }));
    s.script('/contact/status', reply);
    await s.choose('whatsapp');
    expect(sentTo(s, 'Sent on WhatsApp')).toBe(true);
    expect(description(s)).toBe('Open WhatsApp to find your code.');
    await s.advance(3_000);
    expect(sentTo(s, 'Sent by SMS')).toBe(true);
    expect(description(s)).toBe('Check your messages for your code.');
    expect(s.host.textContent).toContain(TEXTED);
    expect(s.host.textContent).not.toContain(WILL_TEXT);
    expect(s.button(/^Get it by SMS$/)).toBeUndefined();
    expect(s.button(/^Send code on WhatsApp$/)).toBeUndefined();
    await s.advance(30_000);
    expect(s.button(/^Resend code$/)).toBeDefined();
  });

  it('keeps WhatsApp while the poll shows the same single code', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp', status: 'unknown' }));
    s.script('/contact/status', polled('whatsapp', 1));
    await s.choose('whatsapp');
    await s.advance(3_000);
    expect(sentTo(s, 'Sent on WhatsApp')).toBe(true);
    expect(s.host.textContent).not.toContain(TEXTED);
  });
});

describe('refusals the person cannot fix', () => {
  it('on 402 insufficient_credits, asks them to try later or contact the organisation', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', refused(402, { error: 'insufficient_credits' }));
    await s.choose('whatsapp');
    expect(s.alertText()).toBe("We can't send a code right now. Please try again later or contact Acme Bank.");
  });

  it('on a 402 with no organisation name, leaves the contact clause out', async () => {
    const s = (step = renderPhoneStep());
    s.script('/contact/send', refused(402, { error: 'payment_required' }));
    await s.sendCode();
    expect(s.alertText()).toBe("We can't send a code right now. Please try again later.");
  });

  it('on 422 whatsapp_unavailable with SMS offered, points to a text message and moves the row to SMS', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', refused(422, { error: 'whatsapp_unavailable' }));
    await s.choose('whatsapp');
    expect(s.alertText()).toBe("WhatsApp isn't available for this number. Please get your code by text message instead.");
    expect(s.$('#contact-send-by')!.getAttribute('aria-label')).toBe('Send the code by SMS, change');
    s.script('/contact/send', codeSent());
    await s.click(s.button(/^Send code$/));
    expect(s.requests.filter((r) => r.path === '/contact/send').at(-1)!.body).toMatchObject({ via: 'sms' });
  });
});
