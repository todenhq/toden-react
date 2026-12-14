import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { defaultText } from '../i18n/translate';
import type { EngineView } from '../lib/contact-engine-types';
import { CODE_PANEL_SCREEN } from '../__tests__/code-panel-screen';
import { ContactCodePanel, type ContactCodePanelEngine } from './ContactCodePanel';
import { ContactDeliveryStatus, ContactDeliveryWords } from './ContactDeliveryStatus';
import { ContactPrimaryButton } from './ContactPrimaryButton';

// Accessibility of the engine screen in what static markup can show: the
// status region is in place before its words, names keep the visible label,
// and the other-channel link waits while a resend can not be asked for. What
// needs a DOM (the 150 ms fill, focus, a renamed label) is in the happy-dom
// flow tests, contact-engine-flow-*.test.tsx.

const view = (over: Partial<EngineView> = {}): EngineView => ({
  mode: 'engine', challengeId: 'c1', channel: 'sms', smsFallback: false, textInsteadOpen: true, delivery: 'accepted', statusKey: null,
  resend: 'countdown', resendSeconds: 25, resendNoteKey: null, resendTap: 'none', errorKey: null, errorText: null, errorWaitSeconds: null, expired: false,
  primary: 'verify', codeField: 'enabled', expiresAt: '2026-11-17T10:10:00.000Z', codeLength: 6, ...over,
});
const engine = (v: EngineView, resending = false): ContactCodePanelEngine => ({
  view: v, codeEpoch: 1, resending, onResend: () => undefined, codeAreaRef: { current: null }, announcement: '',
  onResendFocusLost: () => undefined,
});
const panel = (e?: ContactCodePanelEngine) => renderToStaticMarkup(
  <ContactCodePanel
    {...CODE_PANEL_SCREEN}
    code="" onChange={() => undefined} onComplete={() => undefined} codeLength={6} style="segmented"
    expiresAt={null} onResend={() => undefined} otherChannel="whatsapp" engine={e}
  />,
);
// The other-channel pill: its glyph, then the fixed words.
const link = (html: string) => /<button(?:(?!<button).)*?Send code on WhatsApp(?:<\/span>)?<\/button>/.exec(html)?.[0] ?? '';

describe('delivery status region (A2)', () => {
  it('is in place, empty, on the first render, so its first words are announced as a change', () => {
    const html = renderToStaticMarkup(<ContactDeliveryStatus delivery="unknown" statusKey="contact.delivery.unknown" codeEpoch={1} announcement="" />);
    expect(html).toContain('role="status" aria-live="polite" aria-atomic="true"');
    expect(html).not.toContain(defaultText('contact.delivery.unknown'));
  });

  it('then shows an icon and the words', () => {
    const html = renderToStaticMarkup(<ContactDeliveryWords delivery="failed" statusKey="contact.delivery.failed" />);
    expect(html).toContain(defaultText('contact.delivery.failed'));
    expect(html).toContain('data-icon="CircleAlert"');
  });

  it('says a code texted instead, or an expired code, with an info icon, never the success tick', () => {
    for (const key of ['contact.delivery.smsFallbackSent', 'contact.delivery.expired']) {
      const html = renderToStaticMarkup(<ContactDeliveryWords delivery="accepted" statusKey={key} />);
      expect(html).toContain('data-icon="Info"');
      expect(html).not.toContain('CircleCheck');
    }
  });

  it('shows nothing on the happy path (no "Code sent")', () => {
    expect(renderToStaticMarkup(<ContactDeliveryWords delivery="accepted" statusKey={null} />)).toBe('');
  });
});

describe('the waiting "Send a new code" primary (A4)', () => {
  const primary = (waiting: boolean) => renderToStaticMarkup(
    <ContactPrimaryButton label={defaultText('contact.code.sendNew')} busy={false} canSubmit={!waiting} waiting={waiting} />,
  );

  it('holds its visible label in its accessible name', () => {
    const html = primary(true);
    const name = /aria-label="([^"]*)"/.exec(html)?.[1] ?? '';
    expect(name).toBe('Send a new code, not available yet');
    expect(name.startsWith(defaultText('contact.code.sendNew'))).toBe(true);
    expect(html).toContain('aria-disabled="true"');
    expect(html).not.toContain(' disabled=""');
  });

  it('has no override when it can be used', () => {
    expect(primary(false)).not.toContain('aria-label');
  });

  it('is named by a renamed label, not by the default words (round 4 decision 5, QA4-04)', () => {
    const html = renderToStaticMarkup(
      <ContactPrimaryButton label="Get another code" busy={false} canSubmit={false} waiting />,
    );
    expect(/aria-label="([^"]*)"/.exec(html)?.[1]).toBe('Get another code, not available yet');
    expect(html).toContain('>Get another code</button>');
  });
});

describe('the other-channel pill in engine mode (M5-SEC-01, M5-SEC-03)', () => {
  it.each([
    ['the resend countdown runs', engine(view({ resend: 'countdown' }))],
    ['a refusal makes it wait', engine(view({ resend: 'retryWait' }))],
    ['Core is still sending', engine(view({ resend: 'busy', resendSeconds: null }))],
    ['a resend is in flight', engine(view({ resend: 'ready', resendSeconds: null }), true)],
  ])('waits, still focusable, while %s', (_case, e) => {
    const html = link(panel(e));
    expect(html).toContain('aria-disabled="true"');
    expect(html).not.toContain(' disabled=""');
  });

  it.each([
    ['resend is ready', view({ resend: 'ready', resendSeconds: null })],
    ['no further resend can be asked for', view({ resend: 'hidden', resendSeconds: null })],
  ])('can be used when %s', (_case, v) => {
    expect(link(panel(engine(v)))).not.toContain('aria-disabled');
  });

  it('is a plain pill without the engine', () => {
    const html = link(panel());
    expect(html).toContain('disabled:opacity-50');
    expect(html).not.toContain('aria-disabled');
  });
});
