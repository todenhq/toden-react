// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, ok, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// E2E K-WEB-SMS-SWITCH: Core's automatic WhatsApp-to-SMS fallback. Core
// answers the WhatsApp send `accepted` (handed to WhatsApp, not delivered)
// and texts the code by itself about 20 to 30 s later; the status read then
// names SMS and a second send. The step keeps asking while a WhatsApp code
// may still be texted instead (bounded, with backoff), then says so once and
// drops "Get it by SMS", so the person cannot ask for a second SMS.

let step: PhoneStep | null = null;
afterEach(() => step?.unmount());

const OPT_IN = { channels: ['sms', 'whatsapp'] as Array<'sms' | 'whatsapp'>, servedName: 'Acme Bank' };
const TEXTED = "We've sent your code by text message instead.";
const status = (deliveryChannel: string, sendCount: number) => ok({
  challengeId: 'c1', verified: false, expiresAt: '2026-11-17T10:10:00.000Z', deliveryChannel,
  delivery: { status: 'accepted', sendCount, resendAvailableAt: '2026-11-17T10:00:30.000Z' },
  resendAvailableAt: '2026-11-17T10:00:30.000Z',
});
const statusCalls = (s: PhoneStep) => s.paths().filter((p) => p === '/contact/status').length;

describe("Core's SMS fallback of an accepted WhatsApp code", () => {
  it('is seen about 20 s after the send: the SMS line shows once and "Get it by SMS" goes', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp' }));
    s.script('/contact/status', ...Array.from({ length: 5 }, () => status('whatsapp', 1)), status('sms', 2));
    await s.choose('whatsapp');
    // Polls at 3, 6, 9, 12, 18 s read WhatsApp; the one at 24 s reads SMS.
    await s.advance(20_000);
    expect(s.button(/^Get it by SMS$/)).toBeDefined();
    await s.advance(5_000);
    expect(s.statusText()).toBe(TEXTED);
    expect(s.button(/^Get it by SMS$/)).toBeUndefined();
    const calls = statusCalls(s);
    await s.advance(120_000);
    // It stops once Core named SMS.
    expect(statusCalls(s)).toBe(calls);
  });

  it('asks for at most about a minute, backing off, then stops quietly', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp' }));
    s.script('/contact/status', ...Array.from({ length: 20 }, () => status('whatsapp', 1)));
    await s.choose('whatsapp');
    await s.advance(12_000);
    expect(statusCalls(s)).toBe(4);
    await s.advance(48_000);
    expect(statusCalls(s)).toBe(10);
    await s.advance(120_000);
    expect(statusCalls(s)).toBe(10);
    expect(s.statusText()).toBe('');
  });

  it('does not ask after an SMS code is accepted', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'sms' }));
    await s.choose('sms');
    await s.advance(60_000);
    expect(statusCalls(s)).toBe(0);
  });
});
