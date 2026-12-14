// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, refused, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// QA H3: under the v4 notices the consent Core records is the text "Send code
// on WhatsApp", so only a press of a control labelled exactly that may carry
// `whatsappOptIn`. Any other new code for a WhatsApp step shows the number,
// the "Send the code by" row and the main button again; a resend of the code on screen sends no consent (Core keeps the
// first, and its resend body takes none).

let step: PhoneStep | null = null;
afterEach(() => step?.unmount());

const OPT_IN = { channels: ['sms', 'whatsapp'] as Array<'sms' | 'whatsapp'>, servedName: 'Acme Bank' };
const of = (s: PhoneStep, path: string) => s.requests.filter((r) => r.path === path).map((r) => r.body!);
const choiceShown = (s: PhoneStep) => !!s.button(/^Send code on WhatsApp$/) && !!s.$('#contact-send-by');
const usedUp = refused(400, { error: 'invalid_code', attemptsRemaining: 0 });

describe('a new code for a WhatsApp step', () => {
  it('"Send a new code" shows the choice again instead of sending with a fresh consent', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp', resendAt: null }));
    s.script('/contact/check', usedUp);
    await s.choose('whatsapp');
    await s.type('123456');
    await s.flush();
    expect(s.primary().textContent).toBe('Send a new code');
    await s.click(s.primary());
    expect(of(s, '/contact/send')).toHaveLength(1);
    expect(choiceShown(s)).toBe(true);
    // Only the press gives the opt-in again.
    s.script('/contact/send', codeSent({ challengeId: 'c2', deliveryChannel: 'whatsapp' }));
    await s.click(s.button(/^Send code on WhatsApp$/));
    expect(of(s, '/contact/send')[1]).toMatchObject({ via: 'whatsapp', consent: { whatsappOptIn: { noticeId: 'whatsapp_otp_toden_v4' } } });
  });

  it('4.5.0 Core: "Resend code" on a WhatsApp code shows the choice again', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp', legacy: true }));
    await s.choose('whatsapp');
    await s.click(s.button(/^Resend code$/));
    expect(of(s, '/contact/send')).toHaveLength(1);
    expect(choiceShown(s)).toBe(true);
  });

  it('SMS picked from the row shown again sends "Send code" by SMS with no consent', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp', legacy: true }), codeSent({ challengeId: 'c2' }));
    await s.choose('whatsapp');
    await s.click(s.button(/^Resend code$/));
    await s.pick('sms');
    await s.click(s.button(/^Send code$/));
    const second = of(s, '/contact/send')[1]!;
    expect(second).toMatchObject({ via: 'sms' });
    expect(second).not.toHaveProperty('consent');
  });
});

describe('a resend of the WhatsApp code on screen', () => {
  it('sends no consent: Core keeps the first one', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp' }));
    s.script('/contact/resend', codeSent({ deliveryChannel: 'whatsapp', resendAt: '2026-11-17T10:01:00.000Z' }));
    await s.choose('whatsapp');
    await s.advance(30_000);
    await s.click(s.button(/^Resend code$/));
    const [resend] = of(s, '/contact/resend');
    expect(resend).toBeDefined();
    expect(resend).not.toHaveProperty('consent');
  });
});
