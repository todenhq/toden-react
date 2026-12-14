// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, refused, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// The WhatsApp choice on the phone step, rendered for real (user decision
// 2026-12-13): WhatsApp is the default whenever Core serves it, one "Send the
// code by" row under the number says so with Change, its sheet lists only the
// channels Core serves, and the main button says what a press sends. A press
// of "Send code on WhatsApp" is the opt-in and sends at once with it; with SMS
// chosen the button is "Send code" and sends no opt-in. The description names
// the channel Core used, and "Get it by SMS" asks for SMS. Compliance:
// `consent` goes ONLY with a press of "Send code on WhatsApp".

let step: PhoneStep | null = null;
afterEach(() => step?.unmount());

// The retired v2 notice and fallback line: never on screen any more.
const OLD_NOTICE = 'Choose how to get your';
const OLD_FALLBACK = 'If the WhatsApp code doesn’t arrive';
// Core lists WhatsApp in the served channels only when it can route it, and names who sends it.
const OPT_IN = {
  channels: ['sms', 'whatsapp'] as Array<'sms' | 'whatsapp'>, servedName: 'Acme Bank', phone: { whatsappSender: 'toden' as const },
};
const SENT_AT = '2026-11-17T10:00:00.000Z';
const whatsappButton = (s: PhoneStep) => s.button(/^Send code on WhatsApp$/);
const smsButton = (s: PhoneStep) => s.button(/^Send code$/);
const row = (s: PhoneStep) => s.$<HTMLButtonElement>('#contact-send-by');
const radios = () => [...document.body.querySelectorAll<HTMLElement>('[role="radio"]')];
const sends = (s: PhoneStep) => s.requests.filter((r) => r.path === '/contact/send').map((r) => r.body!);
const lastSend = (s: PhoneStep) => sends(s).at(-1);

describe('the WhatsApp choice', () => {
  it('is not shown when the workflow offers SMS only', () => {
    const s = (step = renderPhoneStep());
    expect(whatsappButton(s)).toBeUndefined();
    expect(row(s)).toBeNull();
    expect(s.host.textContent).not.toContain('WhatsApp');
  });

  it('starts on WhatsApp: one row under the number and one main button, no notice and no fallback line', () => {
    const s = (step = renderPhoneStep(OPT_IN));
    const r = row(s)!;
    expect(r.getAttribute('aria-label')).toBe('Send the code by WhatsApp, change');
    expect(r.getAttribute('aria-haspopup')).toBe('dialog');
    // Change at the end of one card row that says "Send the code by" over the channel.
    expect(r.textContent).toBe('Change');
    expect(r.closest('[data-sheet-row]')!.textContent).toBe('Send the code byWhatsAppNeeds WhatsAppChange');
    expect(s.host.textContent).not.toContain(OLD_NOTICE);
    expect(s.host.textContent).not.toContain(OLD_FALLBACK);
    expect(s.host.textContent).not.toContain('Acme Bank');
    const wa = whatsappButton(s)!;
    expect(wa.type).toBe('button');
    expect(smsButton(s)).toBeUndefined();
    // The row sits above the main button.
    expect(r.compareDocumentPosition(wa) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(s.host.querySelector('[role="checkbox"]')).toBeNull();
  });

  it('starts on SMS when Core named no sender, with WhatsApp still in the sheet', async () => {
    const s = (step = renderPhoneStep({ channels: ['sms', 'whatsapp'] }));
    expect(row(s)!.getAttribute('aria-label')).toBe('Send the code by SMS, change');
    expect(smsButton(s)).toBeDefined();
    await s.click(row(s));
    expect(radios().map((r) => r.textContent?.startsWith('WhatsApp') ? 'whatsapp' : 'sms')).toEqual(['whatsapp', 'sms']);
  });

  it('opens a sheet of only the served channels as a radio group, the chosen one checked; a pick closes it', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    await s.click(row(s));
    const group = document.body.querySelector('[role="radiogroup"]')!;
    expect(group.getAttribute('aria-label')).toBe('Send the code by');
    expect(document.body.textContent).toContain('Choose how you get your code');
    expect(radios()).toHaveLength(2);
    expect(radios().map((r) => r.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    expect(document.body.textContent).not.toMatch(/Telegram|Viber/);
    await s.click(radios()[1]);
    expect(row(s)!.getAttribute('aria-label')).toBe('Send the code by SMS, change');
    expect(smsButton(s)).toBeDefined();
    expect(whatsappButton(s)).toBeUndefined();
  });

  it('sends nothing from Enter in the number field while choosing', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    await s.setValue(s.$<HTMLInputElement>('input[type="tel"]')!, '08031234567');
    s.host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await s.flush();
    expect(sends(s)).toEqual([]);
  });

  it('a press of "Send code on WhatsApp" sends WhatsApp with the v4 opt-in, fallbackShown false, then offers "Get it by SMS"', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp' }));
    s.script('/contact/resend', codeSent({ deliveryChannel: 'sms' }));
    await s.choose('whatsapp');
    expect(sends(s)).toHaveLength(1);
    expect(lastSend(s)).toMatchObject({
      via: 'whatsapp',
      consent: { whatsappOptIn: { noticeId: 'whatsapp_otp_toden_v4', locale: 'en', shownAt: SENT_AT, fallbackShown: false } },
    });
    expect(s.host.textContent).toContain('+234 803 123 4567Sent on WhatsApp');
    expect(s.button(/^Get it by SMS$/)!.getAttribute('aria-disabled')).toBe('true');
    await s.advance(30_000);
    await s.click(s.button(/^Get it by SMS$/));
    // The same challenge, its code by SMS: a resend, never a new send, and no opt-in.
    expect(sends(s)).toHaveLength(1);
    const resend = s.requests.filter((r) => r.path === '/contact/resend').at(-1)!.body!;
    expect(resend).toEqual({ challengeId: 'c1', switchTo: 'sms', clientRequestId: expect.any(String) });
    expect(s.host.textContent).toContain('+234 803 123 4567Sent by SMS');
    expect(s.codeField()).toBeTruthy();
  });

  it('with SMS chosen, "Send code" sends SMS with no opt-in, and offers no way back to WhatsApp', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent());
    await s.choose('sms');
    expect(sends(s)).toHaveLength(1);
    expect(lastSend(s)!.via).toBe('sms');
    expect(lastSend(s)).not.toHaveProperty('consent');
    expect(whatsappButton(s)).toBeUndefined();
  });

  it("sends the organisation's own notice id when Core says the step sends from its own account", async () => {
    const s = (step = renderPhoneStep({ ...OPT_IN, phone: { whatsappSender: 'organisation' } }));
    expect(s.host.textContent).not.toContain(OLD_NOTICE);
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp' }));
    await s.choose('whatsapp');
    expect(lastSend(s)).toMatchObject({ via: 'whatsapp', consent: { whatsappOptIn: { noticeId: 'whatsapp_otp_v4', fallbackShown: false } } });
  });

  it('without SMS on offer, shows no row, only "Send code on WhatsApp", and reports fallbackShown false', async () => {
    const s = (step = renderPhoneStep({ channels: ['whatsapp'], servedName: 'Acme Bank' }));
    expect(row(s)).toBeNull();
    expect(smsButton(s)).toBeUndefined();
    expect(s.host.textContent).not.toContain(OLD_FALLBACK);
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp' }));
    await s.choose('whatsapp');
    expect(lastSend(s)).toMatchObject({ via: 'whatsapp', consent: { whatsappOptIn: { fallbackShown: false } } });
  });

  it('is not offered on the consent setting alone, without WhatsApp in the served channels', () => {
    const s = (step = renderPhoneStep({ phone: { consent: { whatsappOptIn: true } }, servedName: 'Acme Bank' }));
    expect(whatsappButton(s)).toBeUndefined();
    expect(row(s)).toBeNull();
  });

  it("follows the country's own channel list for the dial code the field opens on", () => {
    const countryChannels = { NG: ['sms'] as Array<'sms' | 'whatsapp'> };
    // Nigeria (the flow's country): SMS only there, so no row and the plain Send code.
    const ng = (step = renderPhoneStep({ ...OPT_IN, phone: { whatsappSender: 'toden', countryChannels } }));
    expect(row(ng)).toBeNull();
    expect(smsButton(ng)).toBeDefined();
    ng.unmount();
    // Kenya: the step's own list, WhatsApp first.
    const ke = (step = renderPhoneStep({ ...OPT_IN, phone: { whatsappSender: 'toden', countryChannels, defaultCountry: 'KE' } }));
    expect(row(ke)?.getAttribute('aria-label')).toBe('Send the code by WhatsApp, change');
    expect(whatsappButton(ke)).toBeDefined();
  });

  it('shows the choice even when Core served no organisation name, since the button names no one', async () => {
    const s = (step = renderPhoneStep({ ...OPT_IN, servedName: undefined }));
    expect(row(s)).not.toBeNull();
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp' }));
    await s.choose('whatsapp');
    expect(lastSend(s)).toMatchObject({ via: 'whatsapp', consent: { whatsappOptIn: { noticeId: 'whatsapp_otp_toden_v4' } } });
  });

  it('names SMS when Core fell back; the "Send code on WhatsApp" link is a new press with a fresh opt-in', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'sms' }), codeSent({ challengeId: 'c2', deliveryChannel: 'whatsapp' }));
    await s.choose('whatsapp');
    expect(s.host.textContent).toContain('+234 803 123 4567Sent by SMS');
    expect(s.button(/^Get it by SMS$/)).toBeUndefined();
    await s.advance(30_000);
    await s.click(s.button(/^Send code on WhatsApp$/));
    expect(sends(s)).toHaveLength(2);
    const [first, second] = sends(s).map((b) => (b.consent as { whatsappOptIn: { shownAt: string } }).whatsappOptIn);
    expect(first!.shownAt).toBe(SENT_AT);
    expect(second!.shownAt).toBe('2026-11-17T10:00:30.000Z');
    expect(sends(s)[1]).toMatchObject({ via: 'whatsapp', consent: { whatsappOptIn: { noticeId: 'whatsapp_otp_toden_v4', fallbackShown: false } } });
  });

  it("the engine's own fresh send carries no opt-in: the number, the row and the button show again instead", async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp', status: 'failed', resendAt: SENT_AT }));
    s.script('/contact/resend', refused(410, { error: 'challenge_expired' }));
    await s.choose('whatsapp');
    await s.click(s.button(/^Resend code$/));
    await s.flush();
    // No automatic /contact/send: only a press can give the opt-in.
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend']);
    expect(whatsappButton(s)).toBeDefined();
    expect(row(s)).not.toBeNull();
    s.script('/contact/send', codeSent({ challengeId: 'c2' }));
    await s.pick('sms');
    await s.click(smsButton(s));
    expect(sends(s)).toHaveLength(2);
    expect(lastSend(s)).toMatchObject({ via: 'sms' });
    expect(lastSend(s)).not.toHaveProperty('consent');
  });

  it("the engine's own fresh send after an SMS code goes by SMS, with no opt-in", async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ status: 'failed', resendAt: SENT_AT }), codeSent({ challengeId: 'c2' }));
    s.script('/contact/resend', refused(410, { error: 'challenge_expired' }));
    await s.choose('sms');
    await s.click(s.button(/^Resend code$/));
    await s.flush();
    expect(s.paths()).toEqual(['/contact/send', '/contact/resend', '/contact/send']);
    expect(lastSend(s)).toMatchObject({ via: 'sms' });
    expect(lastSend(s)).not.toHaveProperty('consent');
  });

  it.each(['consent_notice_retired', 'consent_notice_unknown'])('on 400 %s, says so plainly and moves the row to SMS', async (error) => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', refused(400, { error }));
    await s.choose('whatsapp');
    expect(s.alertText()).toBe("We couldn't send your code by WhatsApp. Please get it by text message instead.");
    expect(row(s)!.getAttribute('aria-label')).toBe('Send the code by SMS, change');
    s.script('/contact/send', codeSent());
    await s.click(smsButton(s));
    expect(lastSend(s)).toMatchObject({ via: 'sms' });
    expect(lastSend(s)).not.toHaveProperty('consent');
  });

  it.each(['consent_notice_retired', 'consent_notice_unknown'])('on 400 %s on a WhatsApp-only step, offers no SMS', async (error) => {
    const s = (step = renderPhoneStep({ channels: ['whatsapp'], servedName: 'Acme Bank' }));
    s.script('/contact/send', refused(400, { error }));
    await s.choose('whatsapp');
    expect(s.alertText()).toBe("We couldn't send your code by WhatsApp right now. Please try again later or contact Acme Bank.");
    expect(smsButton(s)).toBeUndefined();
  });

  it('without WhatsApp on offer, keeps the Send button on SMS and shows no row', () => {
    const s = (step = renderPhoneStep({ channels: ['sms'] }));
    expect(s.button(/^Send code$/)).toBeDefined();
    expect(whatsappButton(s)).toBeUndefined();
    expect(row(s)).toBeNull();
  });
});

describe('when Core cannot send by WhatsApp (422 whatsapp_unavailable)', () => {
  const unavailable = refused(422, { error: 'whatsapp_unavailable', message: 'WhatsApp is unavailable.' });

  it('says so plainly and names the organisation to contact', async () => {
    const s = (step = renderPhoneStep({ channels: ['whatsapp'], servedName: 'Acme Bank' }));
    s.script('/contact/send', unavailable);
    await s.choose('whatsapp');
    expect(s.alertText()).toBe("We can't send codes by WhatsApp right now. Please try again later or contact Acme Bank.");
  });

  it('falls back to the host\'s name, then to a plain description, when Core served none', async () => {
    const s = (step = renderPhoneStep({ channels: ['whatsapp'], hostName: 'Host Brand' }));
    s.script('/contact/send', unavailable);
    await s.choose('whatsapp');
    expect(s.alertText()).toContain('contact Host Brand.');
    s.unmount();
    const bare = (step = renderPhoneStep({ channels: ['whatsapp'] }));
    bare.script('/contact/send', unavailable);
    await bare.choose('whatsapp');
    expect(bare.alertText()).toContain('contact the organisation that asked you to verify.');
  });
});
