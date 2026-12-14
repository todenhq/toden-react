// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, refused, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// The code screen, rendered for real (user, 2026-12-13, laid out as React
// Native): the channel's hero beside "Enter the 6-digit code" and where to
// look, the Sandbox test-mode pill, the cells, the Resend and other-channel
// pills under them, the card saying where it went (with Change) and to keep it
// private, the wrong-code tint and the verified check. No Paste code.

let step: PhoneStep | null = null;
afterEach(() => step?.unmount());

const OPT_IN = {
  channels: ['sms', 'whatsapp'] as Array<'sms' | 'whatsapp'>, servedName: 'Acme Bank', phone: { whatsappSender: 'toden' as const },
};
const text = (s: PhoneStep) => s.host.textContent ?? '';

describe('the code screen', () => {
  it('titles the screen with the code, says where to look, and names where it went and to keep it private', async () => {
    const s = (step = renderPhoneStep(OPT_IN));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp' }));
    await s.choose('whatsapp');
    const title = s.$('#contact-code-title')!;
    expect(title.textContent).toBe('Enter the 6-digit code');
    // The title names the field; no label is drawn over the cells.
    expect(s.host.querySelector('[aria-labelledby="contact-code-title"]')).not.toBeNull();
    expect(s.host.querySelector('label[for="contact-code"]')).toBeNull();
    expect(text(s)).toContain('Open WhatsApp to find your code.');
    expect(text(s)).toContain('+234 803 123 4567Sent on WhatsAppChange');
    expect(s.button(/^Change phone number$/)).toBeDefined();
    expect(text(s)).toContain('Keep this code privateNo one from Toden or Acme Bank will ask for it.');
    expect(text(s)).not.toContain('Didn’t get it?');
    expect(text(s)).not.toContain('Paste code');
    expect(s.$('[data-testid="contact-test-mode"]')).toBeNull();
    // The order: the title, the cells, the pills, then the card.
    const html = s.host.innerHTML;
    expect(html.indexOf('Enter the 6-digit code')).toBeLessThan(html.indexOf('id="contact-code"'));
    expect(html.indexOf('id="contact-code"')).toBeLessThan(html.indexOf('data-contact-pills'));
    expect(html.indexOf('data-contact-pills')).toBeLessThan(html.indexOf('Keep this code private'));
  });

  it('shows the test-mode pill over the cells in Sandbox, and says SMS for a text message', async () => {
    const s = (step = renderPhoneStep({ environment: 'SANDBOX' }));
    s.script('/contact/send', codeSent());
    await s.sendCode();
    expect(text(s)).toContain('Check your messages for your code.');
    expect(text(s)).toContain('+234 803 123 4567Sent by SMS');
    // No organisation name served: the line names nobody.
    expect(text(s)).toContain('Don’t share it with anyone.');
    const pill = s.$('[data-testid="contact-test-mode"]')!;
    expect(pill.textContent).toBe('Test mode  Use 000000. No real code was sent.');
    expect(pill.className).toContain('rounded-full');
    expect(s.host.innerHTML.indexOf('Test mode')).toBeLessThan(s.host.innerHTML.indexOf('id="contact-code"'));
  });

  it('Change goes back to the number, still filled, and a new Send sends again', async () => {
    const s = (step = renderPhoneStep());
    s.script('/contact/send', codeSent(), codeSent({ challengeId: 'c2' }));
    await s.sendCode();
    await s.click(s.button(/^Change phone number$/));
    expect(s.codeField()).toBeNull();
    expect(s.$<HTMLInputElement>('input[type="tel"]')!.value).not.toBe('');
    await s.click(s.button(/^Send code$/));
    expect(s.paths().filter((p) => p === '/contact/send')).toHaveLength(2);
    expect(s.codeField()).toBeTruthy();
  });

  it('tints and shakes the cells on a wrong code, and clears the tint as the person types', async () => {
    const s = (step = renderPhoneStep());
    s.script('/contact/send', codeSent());
    s.script('/contact/check', refused(400, { error: 'invalid_code', attemptsRemaining: 2 }));
    await s.sendCode();
    await s.type('123456');
    await s.flush();
    expect(s.codeField().className).toContain('border-destructive');
    expect(s.codeField().parentElement!.className).toContain('otp-shake');
    await s.type('1');
    expect(s.codeField().className).not.toContain('border-destructive');
  });

  it('shows the drawn check and "Number confirmed" once the code is right', async () => {
    const s = (step = renderPhoneStep());
    s.script('/contact/send', codeSent());
    s.script('/contact/check', { status: 200, body: { verified: true, token: 'tok_1' } });
    await s.sendCode();
    await s.type('000000');
    await s.flush();
    const status = [...s.host.querySelectorAll('[role="status"]')].find((el) => el.textContent === 'Number confirmed');
    expect(status).toBeDefined();
    expect(s.host.querySelector('.contact-verified-tick')).not.toBeNull();
    expect(s.button(/^Continue$/)).toBeUndefined();
  });

  it('lays the cells out from the start edge at a fixed width, with small pills under them', async () => {
    const s = (step = renderPhoneStep({ ...OPT_IN, environment: 'SANDBOX', phone: { ...OPT_IN.phone, inputStyle: 'segmented' } }));
    s.script('/contact/send', codeSent({ deliveryChannel: 'whatsapp' }));
    await s.choose('whatsapp');
    const cells = [...s.host.querySelectorAll<HTMLElement>('[data-otp-cell]')];
    expect(cells).toHaveLength(6);
    // One grid track each, never wider than 48px, the same classes on every cell: none can grow past the others.
    expect(new Set(cells.map((c) => c.className)).size).toBe(1);
    expect(cells[0]!.className).toContain('h-16');
    expect(cells[0]!.parentElement!.style.gridTemplateColumns).toBe('repeat(6, minmax(0, 48px))');
    expect(cells[0]!.parentElement!.className).toContain('justify-start');
    // Resend and the other channel, as small rounded pills in one wrapping row.
    const pills = s.$('[data-contact-pills]')!;
    expect(pills.className).toContain('flex-wrap');
    const buttons = [...pills.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['Resend code in 0:30', 'Get it by SMS']);
    for (const b of buttons) expect(b.className).toContain('rounded-2xl');
    expect(s.host.querySelector('[data-otp-paste]')).toBeNull();
  });

  it('pops each new character in, and cascades a pasted code left to right', async () => {
    const s = (step = renderPhoneStep({ phone: { inputStyle: 'segmented' } }));
    s.script('/contact/send', codeSent());
    await s.sendCode();
    await s.type('1');
    const popped = () => [...s.host.querySelectorAll<HTMLElement>('[data-otp-cell] .otp-char-in')];
    expect(popped().map((el) => el.textContent)).toEqual(['1']);
    expect(popped()[0]!.style.animationDelay).toBe('');
    // A paste of the rest (short of the last cell, so nothing is checked).
    await s.type('12345');
    expect(popped().map((el) => el.style.animationDelay)).toEqual(['', '', '35ms', '70ms', '105ms']);
  });
});
