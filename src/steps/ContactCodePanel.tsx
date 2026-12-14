'use client';

import React from 'react';
import { ContactCodeEntry } from './ContactCodeEntry';
import { ExpiryCountdown } from '../components/ExpiryCountdown';
import type { PhoneOtpChannel } from '../lib/contact-channels';
import { SEND_CODE_ON_WHATSAPP } from '../lib/whatsapp-optin';
import { useText } from '../i18n';
import type { OtpInputStyle } from '../types/config';
import type { EngineView, ResendState } from '../lib/contact-engine-types';
import { stagger } from '../components/SheetParts';
import { ContactDeliveryStatus } from './ContactDeliveryStatus';
import { ContactResendControl } from './ContactResendControl';
import {
  ContactCodeCard, ContactExpiryResendPill, ContactGlyph, ContactHeroRow, ContactPill, ContactTestModePill, type ContactRoute,
} from './ContactParts';

/** What the panel needs in engine mode (steps/useContactEngine.ts). */
export interface ContactCodePanelEngine {
  view: EngineView;
  /** Which code is on screen: a new one is announced even with the same status. */
  codeEpoch: number;
  resending: boolean;
  onResend: () => void;
  codeAreaRef: React.RefObject<HTMLDivElement | null>;
  announcement: string;
  /** The resend button left the screen while it held focus (lib/focus-handoff.ts). */
  onResendFocusLost: () => void;
}

/** Resend states in which no new code can be asked for yet: the other-channel pill waits too. */
const WAITING: readonly ResendState[] = ['busy', 'countdown', 'retryWait'];

/** The heading that names the code field. */
const TITLE_ID = 'contact-code-title';

/**
 * The code-entry half of the contact step, laid out as the chip intro is (user,
 * 2026-12-13, as React Native): the channel's hero beside "Enter the 6-digit
 * code" and where to look; in Sandbox and Development the test-mode pill; the
 * cells from the start edge with the delivery status under them; right under
 * that, small pills for Resend and the other channel, away from the main
 * button so neither is pressed by mistake; then the grouped card saying where
 * the code went (with Change) and to keep it private.
 *
 * A used-up code (`usedUp`: its attempts ran out) disables the field, paste
 * and auto-submit. The step's primary button then sends a new code, so the
 * Resend pill steps aside rather than offer the same action twice.
 *
 * `engine` (phone code engine v2, present only once Core answered with a
 * `delivery`) adds the delivery status line under the field and swaps the
 * plain Resend pill for the resend control. The other-channel pill then
 * waits, still focusable, while a resend is under way or its cooldown runs: a
 * send beside a resend could open a second paid challenge (review M5-SEC-01,
 * M5-SEC-03).
 */
export function ContactCodePanel({
  code,
  onChange,
  onComplete,
  codeLength,
  style,
  expiresAt,
  onResend,
  otherChannel,
  disabled,
  alphanumeric,
  usedUp = false,
  engine,
  codeAreaRef,
  title,
  hint,
  route,
  testCode = null,
  tone = null,
  shakeKey = 0,
  notice = null,
  alert = null,
  card,
}: {
  code: string;
  onChange: (code: string) => void;
  onComplete: (code: string) => void;
  codeLength: number;
  style: OtpInputStyle;
  expiresAt: string | null;
  onResend: (switchTo?: PhoneOtpChannel) => void;
  /** The channel NOT currently in use, when the workflow offers a second one. */
  otherChannel: PhoneOtpChannel | null;
  disabled?: boolean;
  /** Letters as well as digits (config `alphanumericCode`). */
  alphanumeric?: boolean;
  /** The current code's attempts ran out: no entry until a new code is sent. */
  usedUp?: boolean;
  engine?: ContactCodePanelEngine;
  /** Legacy panel: where the engine finds the field after a resend 404 fell back to 4.5.0 (A11Y-05). */
  codeAreaRef?: React.Ref<HTMLDivElement>;
  /** "Enter the 6-digit code": the screen's title, which also names the field. */
  title: string;
  /** Where to look ("Open WhatsApp to find your code."), or the organisation's own words. */
  hint: string;
  /** How the code travelled: the hero's and the card's glyph. */
  route: ContactRoute;
  /** Sandbox and Development: the code to type, shown in the test-mode pill. */
  testCode?: string | null;
  /** The cells' tint after a check, and the wrong-code count that shakes them. */
  tone?: 'error' | 'success' | null;
  shakeKey?: number;
  /** Under the hero: the recovery note, when a submission refused this channel's proof. */
  notice?: React.ReactNode;
  /** Under the pills: what went wrong (a wrong code, a send limit). */
  alert?: React.ReactNode;
  /** The card's rows: where it went, how, and Change; the privacy line. */
  card: Omit<React.ComponentProps<typeof ContactCodeCard>, 'route'>;
}) {
  const t = useText();
  // The other channel, a pill beside Resend: a code that never arrives is usually a channel
  // problem, not a typo. "Get it by SMS" for SMS. For WhatsApp the pill carries the opt-in, so it
  // reads exactly "Send code on WhatsApp", the text Core records as shown (QA H3); never
  // reworded or translated. In engine mode it waits, still focusable, while a resend is out.
  const otherWaits = !!engine && (!!disabled || engine.resending || WAITING.includes(engine.view.resend));
  const otherPill = otherChannel ? (
    <ContactPill
      label={otherChannel === 'sms' ? t('contact.code.textInstead') : SEND_CODE_ON_WHATSAPP}
      glyph={otherChannel}
      waiting={otherWaits}
      disabled={!engine && disabled}
      onClick={() => onResend(otherChannel)}
    />
  ) : null;
  const resend = engine ? (
    <ContactResendControl
      view={engine.view}
      busy={!!disabled || engine.resending}
      onResend={engine.onResend}
      onFocusLost={engine.onResendFocusLost}
    />
  ) : usedUp ? null : expiresAt ? (
    // The expiry rides in the pill, so no line of its own (user, 2026-12-13).
    <ContactExpiryResendPill expiresAt={expiresAt} disabled={disabled} onClick={() => onResend()} />
  ) : (
    <ContactPill label={t('contact.code.resend')} glyph="refresh" disabled={disabled} onClick={() => onResend()} />
  );
  // One timer only in engine mode: the resend countdown. The expiry still applies; the status line says when it passes.
  // Without the engine, the expiry has a line of its own only while no Resend pill carries it (a used-up code).
  const status = engine ? (
    <ContactDeliveryStatus
      delivery={engine.view.delivery}
      statusKey={engine.view.statusKey}
      codeEpoch={engine.codeEpoch}
      announcement={engine.announcement}
    />
  ) : expiresAt && !usedUp ? null : (
    <span className="text-xs text-muted-foreground">
      {expiresAt ? <ExpiryCountdown expiresAt={expiresAt} expiredLabel={t('contact.code.expired')} /> : t('contact.code.expiresSoon')}
    </span>
  );
  const later = (index: number) => ({ className: stagger(index).className, style: stagger(index).style });
  return (
    <div className="flex flex-col gap-6">
      <ContactHeroRow glyph={<ContactGlyph route={route} />} title={title} line={hint} titleId={TITLE_ID} />
      {notice}
      {testCode ? <ContactTestModePill code={testCode} /> : null}
      <div ref={engine ? engine.codeAreaRef : codeAreaRef} {...later(2)}>
        <ContactCodeEntry
          code={code}
          onChange={onChange}
          codeLength={codeLength}
          style={style}
          disabled={disabled || usedUp}
          onComplete={usedUp ? undefined : onComplete}
          alphanumeric={alphanumeric}
          labelledBy={TITLE_ID}
          tone={tone}
          shakeKey={shakeKey}
          status={status}
        />
        {resend || otherPill ? (
          <div data-contact-pills="" className="flex flex-wrap items-center gap-2 pt-2 text-start empty:hidden">
            {resend}
            {otherPill}
          </div>
        ) : null}
      </div>
      {alert}
      <div {...later(4)}>
        <ContactCodeCard route={route} {...card} />
      </div>
    </div>
  );
}
