// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, ok, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// What the code screen says when Core cannot confirm a WhatsApp code: during
// Core's grace period after a refused SMS fallback the status reads `unknown`,
// and the code may still arrive and still works, so the screen never says it
// failed. "Get it by SMS" stays only while Core still allows another code.
// Once Core says the fallback was refused for good (`delivery.reason`
// `sms_fallback_refused`), the screen says neither way worked.

let step: PhoneStep | null = null;
afterEach(() => step?.unmount());

const OPT_IN = { channels: ['sms', 'whatsapp'] as Array<'sms' | 'whatsapp'>, servedName: 'Acme Bank' };
const MAY_ARRIVE = 'Your code may still arrive on WhatsApp. Enter it when it does';
const polled = (delivery: Record<string, unknown>) => ok({
  challengeId: 'c1', verified: false, expiresAt: '2026-11-17T10:10:00.000Z', deliveryChannel: 'whatsapp',
  delivery: { sendCount: 1, ...delivery }, resendAvailableAt: delivery.resendAvailableAt ?? null,
});

describe('a WhatsApp code Core cannot confirm yet', () => {
  it('says the code may still arrive and keeps the field open when Core allows no further code', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp', status: 'pending' }));
    s.script('/contact/status', polled({ status: 'unknown', resendAvailableAt: null }));
    await s.choose('whatsapp');
    await s.advance(3_000);
    expect(s.host.textContent).toContain('Your code may still arrive on WhatsApp. Enter it when it does.');
    expect(s.host.textContent).not.toMatch(/could not send/i);
    expect(s.button(/^Get it by SMS$/)).toBeUndefined();
    expect(s.host.querySelector('input:disabled')).toBeNull();
  });

  it('keeps "Get it by SMS" while Core still allows another code', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp', status: 'pending' }));
    s.script('/contact/status', polled({ status: 'unknown', resendAvailableAt: '2026-11-17T10:00:00.000Z' }));
    await s.choose('whatsapp');
    await s.advance(3_000);
    expect(s.host.textContent).toContain(MAY_ARRIVE);
    expect(s.button(/^Get it by SMS$/)).toBeDefined();
  });

  it('stays honest once the SDK stops asking: the code may still arrive', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp', status: 'pending' }));
    s.script('/contact/status', polled({ status: 'pending', resendAvailableAt: '2026-11-17T10:00:30.000Z' }));
    await s.choose('whatsapp');
    // Ten polls over a minute (a WhatsApp code backs off), then the last state stands.
    for (let i = 0; i < 22; i += 1) await s.advance(3_000);
    expect(s.host.textContent).toContain(MAY_ARRIVE);
    expect(s.host.textContent).not.toMatch(/could not send/i);
    expect(s.host.querySelector('input:disabled')).toBeNull();
  });
});

describe('a WhatsApp code whose text message fallback was refused for good', () => {
  it('says neither way worked and offers a new code', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp', status: 'pending' }));
    s.script('/contact/status', polled({ status: 'failed', resendAvailableAt: null, reason: 'sms_fallback_refused' }));
    await s.choose('whatsapp');
    await s.advance(3_000);
    expect(s.host.textContent).toContain('We could not send your code by WhatsApp or by text message.');
    expect(s.button(/^Get it by SMS$/)).toBeUndefined();
    expect(s.button(/^Send a new code$/)).toBeDefined();
  });
});
