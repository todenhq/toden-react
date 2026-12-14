import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVerificationApi } from '../services/api';
import {
  TEST_CONTACT_OUTCOME_KEYS,
  TEST_CONTACT_TITLE_KEYS,
  pickTestContact,
  selectedTestContact,
  testContactLabel,
  testContactSelected,
  testContactShownValue,
  testContactsControlShown,
  testContactsFrom,
  type TestContact,
} from './test-contacts';
import { DEFAULT_TEXTS } from '../i18n/catalogue';

// Synthetic test numbers and example.com addresses only.
const PHONE: TestContact[] = [
  { value: '+2348021234100', channel: 'phone', country: 'NG', outcome: 'verified', label: 'Verifies first time', tone: 'success' },
  { value: '+2348021234101', channel: 'phone', country: 'NG', outcome: 'whatsapp_undeliverable', label: 'WhatsApp fails, then text message', tone: 'warning' },
];
const EMAIL: TestContact[] = [
  { value: 'verified@example.com', channel: 'email', country: null, outcome: 'verified', label: 'Verifies first time', tone: 'success' },
  { value: 'bounces@example.com', channel: 'email', country: null, outcome: 'undeliverable', label: 'Bounces', tone: 'danger' },
];

afterEach(() => vi.unstubAllGlobals());

describe('where the phone and email Test data control shows', () => {
  it('shows in Sandbox and Development when the server listed rows', () => {
    for (const environment of ['SANDBOX', 'DEVELOPMENT']) {
      expect(testContactsControlShown({ environment, testContacts: PHONE })).toBe(true);
      expect(testContactsControlShown({ environment, testContacts: EMAIL })).toBe(true);
    }
  });

  it('is never shown in Production or an unknown environment, even with rows', () => {
    for (const environment of ['PRODUCTION', undefined, null]) {
      expect(testContactsControlShown({ environment, testContacts: PHONE })).toBe(false);
    }
  });

  it('is not shown without rows, nor in the builder preview', () => {
    expect(testContactsControlShown({ environment: 'SANDBOX', testContacts: [] })).toBe(false);
    expect(testContactsControlShown({ environment: 'SANDBOX', previewMode: true, testContacts: PHONE })).toBe(false);
  });
});

describe('the rows', () => {
  it('has a text of its own for every outcome the server publishes, in English as served', () => {
    expect(Object.keys(TEST_CONTACT_OUTCOME_KEYS.phone)).toEqual([
      'verified', 'whatsapp_undeliverable', 'sms_fallback_refused', 'delivery_unknown', 'not_served', 'send_limit', 'wrong_code',
    ]);
    expect(Object.keys(TEST_CONTACT_OUTCOME_KEYS.email)).toEqual(['verified', 'undeliverable', 'send_failed', 'wrong_code', 'send_limit']);
    for (const keys of Object.values(TEST_CONTACT_OUTCOME_KEYS)) {
      for (const key of Object.values(keys)) expect(DEFAULT_TEXTS[key], key).toBeTruthy();
    }
    expect(DEFAULT_TEXTS['testContacts.phone.outcome.smsFallbackRefused']).toBe('WhatsApp and text message fail');
    expect(DEFAULT_TEXTS['testContacts.email.outcome.undeliverable']).toBe('Bounces');
    expect(DEFAULT_TEXTS[TEST_CONTACT_TITLE_KEYS.phone]).toBe('Test numbers');
    expect(DEFAULT_TEXTS[TEST_CONTACT_TITLE_KEYS.email]).toBe('Test emails');
    expect(DEFAULT_TEXTS['testContacts.control']).toBe('Test data');
  });

  it("labels a known outcome by its channel's key and an unknown one by the server's label", () => {
    const t = (key: string) => `[${key}]`;
    expect(testContactLabel(PHONE[0]!, t)).toBe('[testContacts.phone.outcome.verified]');
    expect(testContactLabel(EMAIL[1]!, t)).toBe('[testContacts.email.outcome.undeliverable]');
    expect(testContactLabel({ ...EMAIL[0]!, outcome: 'whatsapp_undeliverable', label: 'Server words' }, t)).toBe('Server words');
    expect(testContactLabel({ ...PHONE[0]!, outcome: 'toString', label: 'Plain' }, t)).toBe('Plain');
  });

  it('keeps only well-formed rows of the channel asked for', () => {
    const body = {
      testContacts: [
        PHONE[0],
        EMAIL[0],
        { ...PHONE[1], tone: 'blue' },
        { ...PHONE[1], value: ' ' },
        { ...PHONE[1], country: 7 },
        { value: '+2348021234105', channel: 'phone', outcome: 'send_limit', label: 'Send limit reached', tone: 'warning' },
        null,
      ],
    };
    expect(testContactsFrom(body, 'phone')).toEqual([
      PHONE[0],
      { value: '+2348021234105', channel: 'phone', country: null, outcome: 'send_limit', label: 'Send limit reached', tone: 'warning' },
    ]);
    expect(testContactsFrom(body, 'email')).toEqual([EMAIL[0]]);
    expect(testContactsFrom({ error: 'test_contacts_not_available' }, 'phone')).toEqual([]);
    expect(testContactsFrom(null, 'email')).toEqual([]);
  });

  it('shows a number in international format and an address as it is', () => {
    expect(testContactShownValue(PHONE[0]!)).toBe('+234 802 123 4100');
    expect(testContactShownValue({ ...PHONE[0]!, value: 'not a number' })).toBe('not a number');
    expect(testContactShownValue(EMAIL[0]!)).toBe('verified@example.com');
  });
});

describe('the selected row', () => {
  it('matches a number by its digits', () => {
    expect(testContactSelected(PHONE[0]!, '+2348021234100')).toBe(true);
    expect(testContactSelected(PHONE[0]!, '+234 802 123 4100')).toBe(true);
    expect(testContactSelected(PHONE[0]!, '+2348021234101')).toBe(false);
    expect(testContactSelected(PHONE[0]!, '')).toBe(false);
    expect(selectedTestContact(PHONE, '+2348021234101')).toBe(PHONE[1]);
  });

  it('matches an address whatever its case and outer spaces', () => {
    expect(testContactSelected(EMAIL[0]!, ' Verified@Example.com ')).toBe(true);
    expect(testContactSelected(EMAIL[0]!, 'other@example.com')).toBe(false);
    expect(selectedTestContact(EMAIL, null)).toBeNull();
  });
});

describe('picking a row', () => {
  it('fills the field, closes the sheet, then refocuses, and sends nothing', () => {
    const calls: string[] = [];
    pickTestContact(PHONE[1]!, {
      fill: (row) => calls.push(`fill ${row.value} ${row.country}`),
      close: () => calls.push('close'),
      refocus: () => calls.push('refocus'),
    });
    expect(calls).toEqual(['fill +2348021234101 NG', 'close', 'refocus']);
  });
});

describe('the list request', () => {
  const answer = (status: number, body: unknown) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

  it('asks for the phone list of the dial-code country and keeps only phone rows', async () => {
    const fetch = answer(200, { testContacts: [PHONE[0], EMAIL[0]] });
    vi.stubGlobal('fetch', fetch);
    const api = createVerificationApi('https://api.test', 'pk_test_x');
    await expect(api.sandboxTestContacts('phone', 'NG')).resolves.toEqual([PHONE[0]]);
    const url = String((fetch.mock.calls[0] as unknown[])[0]);
    expect(url).toBe('https://api.test/api/v1/sandbox/test-contacts?channel=phone&country=NG');
  });

  it('asks for the email list with no country', async () => {
    const fetch = answer(200, { testContacts: EMAIL });
    vi.stubGlobal('fetch', fetch);
    const api = createVerificationApi('https://api.test', 'pk_test_x');
    await expect(api.sandboxTestContacts('email', 'NG')).resolves.toEqual(EMAIL);
    const url = String((fetch.mock.calls[0] as unknown[])[0]);
    expect(url).toBe('https://api.test/api/v1/sandbox/test-contacts?channel=email');
  });

  it('fails outside Sandbox and Development, which the step reads as no test data', async () => {
    vi.stubGlobal('fetch', answer(404, { error: 'test_contacts_not_available', message: 'Not here' }));
    const api = createVerificationApi('https://api.test', 'pk_live_x');
    await expect(api.sandboxTestContacts('email')).rejects.toBeTruthy();
  });
});
