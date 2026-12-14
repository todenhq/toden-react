// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { codeSent, ok, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';

// The tester's Test data on the phone step, rendered for real: offered in
// Sandbox and Development when Core lists test numbers for the dial code, a
// pick fills the number and its dial code and sends nothing, and Send then
// sends the picked number (lib/test-contacts.ts). Synthetic numbers only.

const NUMBERS = {
  testContacts: [
    { value: '+2348021234100', channel: 'phone', country: 'NG', outcome: 'verified', label: 'Verifies first time', tone: 'success' },
    { value: '+2348021234101', channel: 'phone', country: 'NG', outcome: 'whatsapp_undeliverable', label: 'WhatsApp fails, then text message', tone: 'warning' },
  ],
};

let step: PhoneStep | null = null;
const render = (...args: Parameters<typeof renderPhoneStep>) => (step = renderPhoneStep(...args));
afterEach(() => step?.unmount());

const control = () => step!.host.querySelector<HTMLButtonElement>('[data-testid="test-contacts-control-phone"]');
const radios = () => [...document.querySelectorAll<HTMLButtonElement>('[role="radio"]')];

describe('Test data on the phone step', () => {
  it('asks Core for the dial code\'s test numbers and offers them in Sandbox', async () => {
    const s = render({ environment: 'SANDBOX', replies: { '/sandbox/test-contacts': [ok(NUMBERS)] } });
    await act(async () => { await s.flush(); });
    const asked = s.requests.find((r) => r.path === '/sandbox/test-contacts');
    expect(asked?.url).toBe('https://core.example.test/api/v1/sandbox/test-contacts?channel=phone&country=NG');
    expect(control()?.textContent).toContain('Test data');
  });

  it('fills the picked number and sends it, nothing before Send', async () => {
    const s = render({ environment: 'DEVELOPMENT', replies: { '/sandbox/test-contacts': [ok(NUMBERS)] } });
    await act(async () => { await s.flush(); });
    await s.click(control());
    expect(document.body.textContent).toContain('Test numbers');
    expect(radios().map((r) => r.getAttribute('aria-label'))).toEqual([
      'Verifies first time, +234 802 123 4100',
      'WhatsApp fails, then text message, +234 802 123 4101',
    ]);
    await s.click(radios()[1]);
    expect(s.$<HTMLInputElement>('input[type="tel"]')!.value.replace(/\D/g, '')).toBe('8021234101');
    expect(s.paths()).toEqual(['/sandbox/test-contacts']);
    // The control now speaks the picked outcome.
    expect(control()?.getAttribute('aria-label')).toBe('Test data, WhatsApp fails, then text message');
    s.script('/contact/send', codeSent());
    await s.click(s.button(/^Send code$/));
    const sent = s.requests.find((r) => r.path === '/contact/send');
    expect(sent?.body).toMatchObject({ destination: '+2348021234101' });
  });

  it('offers nothing in Production, nor when Core answers 404', async () => {
    const s = render({ environment: 'PRODUCTION' });
    await act(async () => { await s.flush(); });
    expect(s.paths()).not.toContain('/sandbox/test-contacts');
    expect(control()).toBeNull();
    s.unmount();
    step = null;
    const sandbox = render({
      environment: 'SANDBOX',
      replies: { '/sandbox/test-contacts': [{ status: 404, body: { error: 'test_contacts_not_available', message: 'Not here' } }] },
    });
    await act(async () => { await sandbox.flush(); });
    expect(control()).toBeNull();
  });
});
