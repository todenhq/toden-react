import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ErrorNotice } from '../components/ErrorNotice';
import { defaultText } from '../i18n/translate';
import type { EngineView } from '../lib/contact-engine-types';
import { CODE_PANEL_SCREEN } from '../__tests__/code-panel-screen';
import { ContactCodePanel, type ContactCodePanelEngine } from './ContactCodePanel';
import { ContactDeliveryStatus } from './ContactDeliveryStatus';
import { ContactResendControl } from './ContactResendControl';

// The engine screen's markup: live regions, the waiting control's static
// name, and a legacy panel that is exactly today's.

const view = (over: Partial<EngineView> = {}): EngineView => ({
  mode: 'engine', challengeId: 'c1', channel: 'sms', smsFallback: false, textInsteadOpen: true, delivery: 'accepted', statusKey: null,
  resend: 'countdown', resendSeconds: 25, resendNoteKey: null, resendTap: 'none', errorKey: null, errorText: null, errorWaitSeconds: null, expired: false,
  primary: 'verify', codeField: 'enabled', expiresAt: '2026-11-17T10:10:00.000Z', codeLength: 6, ...over,
});
const control = (v: EngineView, busy = false) =>
  renderToStaticMarkup(<ContactResendControl view={v} busy={busy} onResend={() => undefined} />);
const panelProps = {
  ...CODE_PANEL_SCREEN,
  code: '', onChange: () => undefined, onComplete: () => undefined, codeLength: 6, style: 'segmented' as const,
  expiresAt: null, onResend: () => undefined, otherChannel: null,
};
const engine = (v: EngineView): ContactCodePanelEngine => ({
  view: v, codeEpoch: 1, resending: false, onResend: () => undefined, codeAreaRef: { current: null }, announcement: '',
  onResendFocusLost: () => undefined,
});

describe('delivery status line', () => {
  // Words, icon and reduced motion: contact-engine-a11y.test.tsx.
  it('keeps its line (and region) mounted with nothing to say', () => {
    const html = renderToStaticMarkup(<ContactDeliveryStatus delivery={null} statusKey={null} codeEpoch={1} announcement="" />);
    expect(html).toContain('min-h-5');
    expect(html).toContain('role="status"');
  });
});

describe('resend control', () => {
  it('while waiting stays focusable with one static accessible name', () => {
    const first = control(view({ resendSeconds: 25 }));
    const next = control(view({ resendSeconds: 24 }));
    const name = (html: string) => /aria-label="([^"]*)"/.exec(html)?.[1];
    expect(first).toContain('aria-disabled="true"');
    expect(first).not.toContain(' disabled=""');
    // "{label}, not available yet" (M5R2-08); a renamed label: contact-engine-flow-a11y.test.tsx.
    expect(name(first)).toBe('Resend code, not available yet');
    expect(name(next)).toBe(name(first));
    expect(first).toContain('0:25');
    // A 32px pill whose hit area reaches 44px.
    expect(first).toContain('min-h-8');
    expect(first).toContain('before:-inset-y-1.5');
  });

  it('is "Resend code" when ready', () => {
    const html = control(view({ resend: 'ready', resendSeconds: null, resendTap: 'resend' }));
    expect(html).toContain(defaultText('contact.code.resend'));
    expect(html).not.toContain('aria-disabled');
  });

  it('renders nothing when no further code can be sent', () => {
    expect(control(view({ resend: 'hidden', resendSeconds: null }))).toBe('');
  });

  it('shows the note in place of the control while the last code can be typed', () => {
    const html = control(view({ resend: 'hidden', resendSeconds: null, resendNoteKey: 'contact.delivery.resendLimit' }));
    expect(html).toContain(defaultText('contact.delivery.resendLimit'));
    expect(html).not.toContain('<button');
  });

  it('steps aside when the primary button is the same resend', () => {
    expect(control(view({ resend: 'ready', resendSeconds: null, primary: 'resendNew', codeField: 'disabled' }))).toBe('');
  });

  it('reads as waiting while another request is in flight', () => {
    expect(control(view({ resend: 'ready', resendSeconds: null }), true)).toContain('aria-disabled="true"');
  });
});

describe('code panel', () => {
  it('without the engine is today\'s panel', () => {
    const html = renderToStaticMarkup(<ContactCodePanel {...panelProps} />);
    expect(html).toContain(defaultText('contact.code.expiresSoon'));
    expect(html).toContain(defaultText('contact.code.resend'));
    expect(html).not.toContain('role="status"');
  });

  it('without the engine carries the expiry in the Resend pill, described to screen readers, with no line of its own', () => {
    const expiresAt = new Date(Date.now() + 257_000).toISOString();
    const html = renderToStaticMarkup(<ContactCodePanel {...panelProps} expiresAt={expiresAt} />);
    const pill = /<button[^>]*aria-describedby="([^"]+)"[^>]*>(.*?)<\/button>/.exec(html)!;
    expect(pill[2]).toContain(defaultText('contact.code.resend'));
    expect(pill[2]).toContain('data-contact-expiry');
    expect(pill[2]).toMatch(/<strong class="font-bold tabular-nums">4:1[67]<\/strong>/);
    // Open at once: resending never waits here.
    expect(pill[0]).not.toContain('aria-disabled');
    expect(html).toMatch(new RegExp(`id="${pill[1]}"><span>The code expires in 4:1[67]<`));
    // Named by its words alone, so the name does not tick.
    expect(pill[0]).toContain('aria-label="Resend code"');
    expect(html.match(/The code expires in/g)).toHaveLength(1);
  });

  it('without the engine keeps the expiry line when the code is used up and no Resend pill carries it', () => {
    const expiresAt = new Date(Date.now() + 257_000).toISOString();
    const html = renderToStaticMarkup(<ContactCodePanel {...panelProps} expiresAt={expiresAt} usedUp />);
    expect(html).not.toContain('data-contact-expiry');
    expect(html).toMatch(/<span class="text-xs text-muted-foreground"><span>The code expires in 4:1[67]<\/span>/);
  });

  it('with the engine adds the status line and leaves no static expiry when Core named none', () => {
    const html = renderToStaticMarkup(<ContactCodePanel {...panelProps} engine={engine(view())} />);
    expect(html).toContain('role="status"');
    expect(html).not.toContain(defaultText('contact.code.expiresSoon'));
    expect(html).toContain('aria-label="Resend code, not available yet"');
  });

  it('with no further code shows no resend control and no countdown', () => {
    const html = renderToStaticMarkup(
      <ContactCodePanel {...panelProps} engine={engine(view({ resend: 'hidden', resendSeconds: null }))} />,
    );
    expect(html).not.toContain(defaultText('contact.code.resend'));
    expect(html).not.toMatch(/\d:\d\d/);
  });

  it('errors stay an alert', () => {
    expect(renderToStaticMarkup(<ErrorNotice>x</ErrorNotice>)).toContain('role="alert"');
  });
});
