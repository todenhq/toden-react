import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { vi } from 'vitest';
import { VerificationProvider } from '../context/VerificationContext';
import { VerificationConfigProvider } from '../context/VerificationConfigContext';
import type { WorkflowTexts } from '../i18n/types';
import type { PhoneVerificationConfig } from '../types/config';
import { createVerificationApi } from '../services/api';
import { ContactVerificationStep } from '../steps/ContactVerificationStep';

// The phone step rendered for real (happy-dom, React's `act`, fake timers)
// over the real api client and a scripted `fetch`. Each path answers from its
// own queue; `hold(path)` queues an answer the test releases by hand, to keep
// a request in flight. Every request is logged as `path` plus its URL, JSON body and headers.
// Test files opt in with `// @vitest-environment happy-dom` on their first line.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export const T0 = Date.parse('2026-11-17T10:00:00.000Z');
const BASE = 'https://core.example.test';

export type Reply = { status: number; body: Record<string, unknown> } | 'network';
export const ok = (body: Record<string, unknown>): Reply => ({ status: 200, body });
export const refused = (status: number, body: Record<string, unknown>): Reply => ({ status, body });

/** A send or resend 200 from Core's engine (`delivery` present), or a 4.5.0 answer (`legacy`). */
export function codeSent(opts: { challengeId?: string; status?: string; resendAt?: string | null; legacy?: boolean; deliveryChannel?: string } = {}) {
  const { challengeId = 'c1', status = 'accepted', resendAt = '2026-11-17T10:00:30.000Z', legacy = false, deliveryChannel = 'sms' } = opts;
  const base = { challengeId, expiresAt: '2026-11-17T10:10:00.000Z', deliveryChannel, codeLength: 6 };
  return ok(legacy ? base : { ...base, delivery: { status, sendCount: 1, resendAvailableAt: resendAt }, resendAvailableAt: resendAt });
}

export function renderPhoneStep(opts: {
  texts?: WorkflowTexts;
  channels?: Array<'sms' | 'whatsapp'>;
  /** Further phone step settings, such as the WhatsApp choice's. */
  phone?: Partial<PhoneVerificationConfig>;
  /** The organisation's name as Core serves it (`branding.companyName`). */
  servedName?: string;
  /** The host's own appearance name, which the WhatsApp notice never uses. */
  hostName?: string;
  /** The server environment Core serves (`serverConfig.environment`). */
  environment?: 'SANDBOX' | 'DEVELOPMENT' | 'PRODUCTION';
  /** Answers queued before the step mounts, for the requests it makes as it opens. */
  replies?: Record<string, Reply[]>;
} = {}) {
  vi.useFakeTimers({ now: T0, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  const scripts = new Map<string, Array<Reply | Promise<Reply>>>(Object.entries(opts.replies ?? {}));
  const requests: Array<{ path: string; url: string; body: Record<string, unknown> | null; headers: Headers }> = [];
  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const path = url.pathname.replace('/api/v1', '');
    // Not logged: the liveness voice manifest the config provider fetches on
    // mount (4.5.0) is not one of the contact step's requests.
    if (path.startsWith('/assets/')) return new Response('{}', { status: 404 });
    const key = path.startsWith('/contact/challenges/') ? '/contact/status' : path;
    requests.push({ path: key, url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null, headers: new Headers(init?.headers) });
    const reply = await (scripts.get(key)?.shift() ?? 'network');
    if (reply === 'network') throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'content-type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchMock);

  const api = createVerificationApi(BASE, 'pk_test_example');
  const host = document.createElement('div');
  document.body.append(host);
  const root: Root = createRoot(host);
  act(() => root.render(
    <VerificationProvider>
      <VerificationConfigProvider
        apiKey="pk_test_example" country="NG" apiOverride={api} serverConfigOverride={{ status: 'ready', idTypes: [], ...(opts.environment ? { environment: opts.environment } : {}), ...(opts.servedName ? { branding: { companyName: opts.servedName } } : {}) }}
        appearance={opts.hostName ? { companyName: opts.hostName } : undefined}
        phoneVerification={{ enabled: true, inputStyle: 'text', codeLength: 6, maxAttempts: 3, channels: opts.channels, ...opts.phone }}
        texts={opts.texts}
      >
        <ContactVerificationStep channel="phone" />
      </VerificationConfigProvider>
    </VerificationProvider>,
  ));

  const script = (path: string, ...replies: Reply[]) => {
    scripts.set(path, [...(scripts.get(path) ?? []), ...replies]);
  };
  const hold = (path: string) => {
    let release: (r: Reply) => void = () => undefined;
    script(path);
    scripts.get(path)!.push(new Promise<Reply>((resolve) => { release = resolve; }));
    return async (r: Reply) => { await act(async () => { release(r); await flush(); }); };
  };
  const flush = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); };
  const advance = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
  const $ = <T extends Element>(selector: string) => host.querySelector<T>(selector);
  const buttons = () => [...host.querySelectorAll('button')];
  const button = (name: RegExp) => buttons().find((b) => name.test(b.textContent ?? '') || name.test(b.getAttribute('aria-label') ?? ''));
  const setValue = async (input: HTMLInputElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await flush();
    });
  };
  const click = async (el: HTMLElement | undefined | null) => {
    if (!el) throw new Error('nothing to click');
    await act(async () => { el.click(); await flush(); });
  };
  const codeField = () => $<HTMLInputElement>('#contact-code')!;

  return {
    host, requests, script, hold, advance, flush, $, button, buttons, click, setValue, codeField,
    paths: () => requests.map((r) => r.path),
    /** Types a number and taps "Send code". */
    async sendCode() {
      await setValue($<HTMLInputElement>('input[type="tel"]')!, '08031234567');
      await click(button(/^Send code$/));
    },
    /**
     * Types a number, picks the channel under "Send the code by" when it is not already the
     * chosen one (the row's Change sheet), and presses the main button.
     */
    async choose(channel: 'whatsapp' | 'sms') {
      await setValue($<HTMLInputElement>('input[type="tel"]')!, '08031234567');
      await this.pick(channel);
      await click(button(channel === 'whatsapp' ? /^Send code on WhatsApp$/ : /^Send code$/));
    },
    /** Picks a channel in the "Send the code by" sheet, unless it is already chosen. */
    async pick(channel: 'whatsapp' | 'sms') {
      const name = channel === 'whatsapp' ? 'WhatsApp' : 'SMS';
      const row = $<HTMLButtonElement>('#contact-send-by');
      if (!row || row.getAttribute('aria-label') === `Send the code by ${name}, change`) return;
      await click(row);
      const radios = [...document.body.querySelectorAll<HTMLElement>('[role="radio"]')];
      await click(radios.find((r) => r.textContent?.startsWith(name)));
    },
    type: (code: string) => setValue(codeField(), code),
    primary: () => $<HTMLButtonElement>('button[type="submit"]')!,
    statusText: () => host.querySelector('[role="status"][aria-atomic="true"]')?.textContent ?? null,
    /** The hidden one-off announcer: the ready text and the resend notes (design 5.4). */
    announcer: () => host.querySelector<HTMLElement>('[role="status"]:not([aria-atomic])'),
    alertText: () => host.querySelector('[role="alert"]')?.textContent ?? null,
    unmount() {
      act(() => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    },
  };
}

export type PhoneStep = ReturnType<typeof renderPhoneStep>;
