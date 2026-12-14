'use client';

import React, { useId } from 'react';
import { FlaskConical, Lock, Mail, MessageSquare, RefreshCcw, Timer } from '../components/icons';
import { ExpiryCountdown } from '../components/ExpiryCountdown';
import { VisuallyHidden } from '../components/VisuallyHidden';
import { Button } from '../components/ui/button';
import { SheetCard, SheetHero, SheetRow, SheetTile, stagger } from '../components/SheetParts';
import { WhatsAppIcon } from '../components/WhatsAppIcon';
import { cn } from '../lib/utils';
import { useText } from '../i18n';

// ---------------------------------------------------------------------------
// The pieces the contact step's entry and code screens are drawn from (user,
// 2026-12-13, as the React Native SDK lays them out), in the chip intro's
// language (components/SheetParts.tsx): the hero beside the screen's title and
// its line, the Sandbox test-mode pill, the small bordered pills under the code
// cells, and the grouped card saying where the code went and to keep it private.
// ---------------------------------------------------------------------------

/** How the code travels, for its glyph. */
export type ContactRoute = 'whatsapp' | 'sms' | 'email';

/** The route's glyph in the current colour: the WhatsApp mark, the message bubble, the envelope. */
export function ContactGlyph({ route, className }: { route: ContactRoute; className?: string }) {
  if (route === 'whatsapp') return <WhatsAppIcon className={className} />;
  const Icon = route === 'email' ? Mail : MessageSquare;
  return <Icon className={className} aria-hidden />;
}

/** The hero in its two soft rings beside the screen's title and its line, one row. */
export function ContactHeroRow({
  glyph,
  title,
  line,
  titleId,
}: {
  glyph: React.ReactNode;
  title: string;
  line: React.ReactNode;
  /** The title's id, when it names a field (the code cells). */
  titleId?: string;
}) {
  return (
    <div className={cn('flex items-center gap-4 pt-2', stagger(0).className)} style={stagger(0).style}>
      <SheetHero glyph={glyph} />
      <div className="min-w-0 flex-1">
        <h3 id={titleId} className="font-heading text-xl font-semibold leading-tight text-foreground">{title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{line}</p>
      </div>
    </div>
  );
}

/** Sandbox and Development: Core's test code, as one slim pill in the brand colour at the start edge. */
export function ContactTestModePill({ code }: { code: string }) {
  const t = useText();
  return (
    <p
      data-testid="contact-test-mode"
      className="inline-flex max-w-full items-center gap-1.5 self-start rounded-full border border-primary/40 bg-primary/[0.08] px-2.5 py-1 text-start text-xs leading-4 text-primary"
    >
      <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>
        <strong className="font-bold">{t('contact.codeScreen.testModeTitle')}</strong>
        {'  '}
        {t('contact.codeScreen.testModeBody', { code })}
      </span>
    </p>
  );
}

/**
 * The class of a small pill under the code cells: 32px tall, a 44px hit area,
 * a thin edge. The 16px radius is fully round at that height, and stays a soft
 * capsule when long words (the expired line) take a second line.
 */
export function contactPillClass(waiting: boolean): string {
  return cn(
    'relative inline-flex min-h-8 items-center gap-1 rounded-2xl border px-2.5 py-1 text-start text-xs tabular-nums transition-colors',
    // The hit area reaches 44px without changing how big the pill looks.
    "before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-['']",
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    waiting
      ? 'cursor-default border-border font-normal text-muted-foreground'
      : 'border-primary/40 font-semibold text-primary hover:bg-primary/[0.06]',
  );
}

/** A pill's leading glyph: refresh for Resend, the channel's own for switching. */
export function PillGlyph({ glyph }: { glyph: 'refresh' | 'sms' | 'whatsapp' }) {
  if (glyph === 'refresh') return <RefreshCcw className="h-3.5 w-3.5 shrink-0" aria-hidden />;
  return <ContactGlyph route={glyph} className="h-3.5 w-3.5 shrink-0" />;
}

/**
 * One small pill under the cells (a plain Resend, the other channel). While it
 * waits it stays focusable (`aria-disabled`) and does nothing, so focus is
 * not dropped; a disabled one (`disabled`) is out of the Tab order.
 */
export function ContactPill({
  label,
  glyph,
  waiting = false,
  disabled = false,
  onClick,
  trailing,
  describedBy,
}: {
  label: string;
  glyph: 'refresh' | 'sms' | 'whatsapp';
  waiting?: boolean;
  disabled?: boolean;
  onClick: () => void;
  /** After a thin divider at the pill's end (the code's expiry). */
  trailing?: React.ReactNode;
  /** The id of the element that describes the pill to screen readers. */
  describedBy?: string;
}) {
  const muted = waiting || disabled;
  return (
    <button
      type="button"
      className={cn(contactPillClass(muted), 'disabled:opacity-50')}
      aria-disabled={waiting || undefined}
      // A ticking end part stays out of the name, so the name never changes every second.
      aria-label={trailing ? label : undefined}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => {
        if (!muted) onClick();
      }}
    >
      <PillGlyph glyph={glyph} />
      <span className="whitespace-nowrap">{label}</span>
      {trailing ? (
        <>
          <span aria-hidden className="mx-1 h-3.5 w-px shrink-0 bg-current opacity-30" />
          {trailing}
        </>
      ) : null}
    </button>
  );
}

/**
 * Resend without the phone code engine, carrying the code's expiry (user,
 * 2026-12-13): "Resend code", a thin divider, a small timer and the time left
 * in bold tabular figures ("4:17"), ticking; once the code has expired, the
 * expired words, muted. Resending is open from the start, as it always was
 * here. Screen readers get "The code expires in 4:17" as the pill's
 * description, read when they reach it and never announced as it ticks.
 */
export function ContactExpiryResendPill({
  expiresAt,
  disabled,
  onClick,
}: {
  expiresAt: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  const t = useText();
  const descriptionId = useId();
  return (
    <>
      <ContactPill
        label={t('contact.code.resend')}
        glyph="refresh"
        disabled={disabled}
        onClick={onClick}
        describedBy={descriptionId}
        trailing={(
          <span data-contact-expiry="" className="inline-flex min-w-0 items-center gap-1">
            <Timer className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <ExpiryCountdown
              expiresAt={expiresAt}
              timeOnly
              expiredLabel={t('contact.code.expired')}
            />
          </span>
        )}
      />
      <VisuallyHidden>
        <span id={descriptionId}>
          <ExpiryCountdown expiresAt={expiresAt} expiredLabel={t('contact.code.expired')} />
        </span>
      </VisuallyHidden>
    </>
  );
}

/**
 * The grouped card under the code: where it went (the destination, how it was
 * sent, and Change back to the field), then keeping it private, naming the
 * organisation when its name is known.
 */
export function ContactCodeCard({
  route,
  destination,
  sentBy,
  change,
  privacy,
}: {
  route: ContactRoute;
  destination: string;
  sentBy: string;
  /** Change: its visible word, its spoken name, and the way back. None once verified. */
  change: { label: string; name: string; disabled?: boolean; onClick: () => void } | null;
  privacy: string;
}) {
  const t = useText();
  return (
    <SheetCard as="ul">
      <SheetRow
        as="li"
        leading={<SheetTile glyph={<ContactGlyph route={route} />} />}
        title={<span dir="ltr" className="[overflow-wrap:anywhere]">{destination}</span>}
        caption={sentBy}
        trailing={change ? <ContactChangeButton {...change} /> : null}
      />
      <SheetRow as="li" icon={Lock} title={t('contact.codeScreen.privateTitle')} caption={privacy} />
    </SheetCard>
  );
}

/** The ghost "Change" at a card row's end, in the primary colour. */
export function ContactChangeButton({
  label,
  name,
  disabled,
  onClick,
  id,
  buttonRef,
  haspopup,
}: {
  label: string;
  name: string;
  disabled?: boolean;
  onClick: () => void;
  id?: string;
  buttonRef?: React.Ref<HTMLButtonElement>;
  haspopup?: boolean;
}) {
  return (
    <Button
      ref={buttonRef}
      id={id}
      type="button"
      variant="ghost"
      size="sm"
      className="-me-2 shrink-0 font-semibold text-primary hover:bg-primary/[0.08] hover:text-primary"
      aria-label={name}
      aria-haspopup={haspopup ? 'dialog' : undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {label}
    </Button>
  );
}
