'use client';

import React from 'react';
import { cn } from '../lib/utils';
import { BadgeCheck, type AppIconComponent } from './icons';
import { useText } from '../i18n';

// ---------------------------------------------------------------------------
// The pieces every sheet and explaining screen is drawn from, in the chip
// intro's language (components/NfcIntro.tsx; the mobile SDKs' SheetParts,
// 2026-12-02): an icon in two soft rings over a left-aligned title, one soft
// grouped card with a round tinted tile leading each row and a hairline
// between rows, and a tinted note for the one thing to know.
//
// Tints are the mobile SDKs' hex alphas as fractions: 14 = 8%, 1A = 10%,
// 24 = 14%, 2E = 18%.
// ---------------------------------------------------------------------------

type Tone = 'primary' | 'error';

const SUCCESS = 'var(--verification-success,#0DA211)';
const ERROR = 'var(--verification-error,#BD1B09)';

/**
 * An icon in two soft rings: the opening of an explaining sheet. `glyph` draws
 * a mark that is not an app icon (the WhatsApp mark) in its place, 26px in the
 * primary colour.
 */
export function SheetHero({
  icon: Icon,
  glyph,
  tone = 'primary',
  className,
}: {
  icon?: AppIconComponent;
  glyph?: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  const error = tone === 'error';
  return (
    <div
      aria-hidden
      className={cn(
        'flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-full',
        error ? 'bg-[color-mix(in_srgb,var(--verification-error,#BD1B09)_8%,transparent)]' : 'bg-primary/[0.08]',
        className,
      )}
    >
      <div
        className={cn(
          'flex h-[52px] w-[52px] items-center justify-center rounded-full',
          error ? 'bg-[color-mix(in_srgb,var(--verification-error,#BD1B09)_18%,transparent)]' : 'bg-primary/[0.18]',
        )}
      >
        {glyph ? (
          <span className="flex h-[26px] w-[26px] items-center justify-center text-primary [&>svg]:h-full [&>svg]:w-full">{glyph}</span>
        ) : Icon ? (
          <Icon className="h-[26px] w-[26px]" style={{ color: error ? ERROR : 'var(--primary)' }} />
        ) : null}
      </div>
    </div>
  );
}

/**
 * The close beside a sheet's hero: drawn in the sheet's pinned bar, 12px from
 * the top and the end edge, so it never scrolls away (ui/drawer.tsx, user
 * 2026-12-12).
 */
export { SheetCloseButton } from './ui/drawer';

/** A sheet's opening: the hero, then its title and one line of why, left-aligned. */
export function SheetIntro({
  icon,
  title,
  description,
  tone,
  titleId,
  descriptionId,
}: {
  icon: AppIconComponent;
  title: string;
  description?: string | null;
  tone?: Tone;
  titleId?: string;
  descriptionId?: string;
}) {
  return (
    <div>
      <SheetHero icon={icon} tone={tone} />
      <h3 id={titleId} data-sheet-title="" className="mt-4 font-heading text-2xl font-semibold text-foreground">
        {title}
      </h3>
      {description ? (
        <p id={descriptionId} className="mt-1 text-base text-muted-foreground">
          {description}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The soft grouped card the rows sit in: the soft surface, no border, hairlines
 * between rows. Inside a sheet's body (`data-sheet-body`) it runs to the
 * sheet's edges with square sides, and its rows take the body's padding, so the
 * list is not inset twice (user, 2026-12-11; globals.css).
 */
export function SheetCard({
  children,
  role,
  label,
  as: Tag = 'div',
  className,
}: {
  children: React.ReactNode;
  role?: 'radiogroup' | 'list' | 'group';
  label?: string;
  as?: 'div' | 'ul' | 'ol';
  className?: string;
}) {
  return (
    <Tag
      role={role}
      aria-label={label}
      data-sheet-card=""
      className={cn('divide-y divide-border overflow-hidden rounded-2xl bg-surface-soft', className)}
    >
      {children}
    </Tag>
  );
}

/** The round tinted tile leading a row: 40px, the glyph 20px in the tint. `glyph` draws a non-icon mark (the WhatsApp mark) instead. */
export function SheetTile({
  icon: Icon,
  glyph,
  tone = 'primary',
  className,
  children,
}: {
  icon?: AppIconComponent;
  glyph?: React.ReactNode;
  tone?: 'primary' | 'success';
  className?: string;
  /** A badge pinned to the tile's corner (a number, a check). */
  children?: React.ReactNode;
}) {
  const success = tone === 'success';
  return (
    <span
      aria-hidden
      className={cn(
        'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
        success ? 'bg-[color-mix(in_srgb,var(--verification-success,#0DA211)_14%,transparent)]' : 'bg-primary/[0.14]',
        className,
      )}
    >
      {glyph ? (
        <span className="flex h-5 w-5 items-center justify-center text-primary [&>svg]:h-full [&>svg]:w-full">{glyph}</span>
      ) : Icon ? (
        <Icon className="h-5 w-5" style={{ color: success ? SUCCESS : 'var(--primary)' }} />
      ) : null}
      {children}
    </span>
  );
}

/** A number worn on a tile's corner: the place in a sequence, ringed in the card's colour. */
export function TileBadge({ n }: { n: number }) {
  return (
    <span
      aria-hidden
      className="absolute -end-[5px] -top-[5px] flex h-5 w-5 items-center justify-center rounded-full border-2 border-surface-soft bg-primary text-[10px] font-bold leading-3 tabular-nums text-primary-foreground"
    >
      {n}
    </span>
  );
}

/** A radio at a row's end. Drawn, not a native input: the row carries the role. */
export function SheetRadio({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2',
        on ? 'border-primary' : 'border-[#B8BDC8] dark:border-[#646C7D]',
      )}
    >
      {on ? <span className="h-2.5 w-2.5 rounded-full bg-primary" /> : null}
    </span>
  );
}

/**
 * One row of a SheetCard: a leading tile (or any leading node), a title and a
 * caption, and an optional end (a radio, a check). A button when it has an
 * `onClick`; the chosen row is lightly tinted.
 */
export function SheetRow({
  icon,
  leading,
  stage,
  title,
  caption,
  selected = false,
  trailing,
  onClick,
  role,
  label,
  disabled,
  tabIndex,
  children,
  as: Tag = 'div',
}: {
  icon?: AppIconComponent;
  /** Instead of the icon tile: a flag, a photo. */
  leading?: React.ReactNode;
  /** Small above the title ("Send the code by"), as SheetReasons draws it. */
  stage?: React.ReactNode;
  title: React.ReactNode;
  caption?: React.ReactNode;
  selected?: boolean;
  trailing?: React.ReactNode;
  onClick?: () => void;
  role?: 'radio' | 'button';
  label?: string;
  disabled?: boolean;
  /** A radio group's roving focus: 0 on the checked row, -1 on the others. */
  tabIndex?: number;
  /** Anything under the caption (a list of documents). */
  children?: React.ReactNode;
  /** The element a static row renders as (`li` inside a list card). */
  as?: 'div' | 'li';
}) {
  const body = (
    <>
      {leading ?? (icon ? <SheetTile icon={icon} /> : null)}
      <span className={cn('min-w-0 flex-1', children && 'pt-0.5')}>
        {stage ? <span className="mb-px block text-xs font-semibold leading-4 text-muted-foreground">{stage}</span> : null}
        <span className="block text-base font-semibold text-foreground">{title}</span>
        {caption ? <span className="mt-0.5 block text-sm text-muted-foreground">{caption}</span> : null}
        {children}
      </span>
      {trailing}
    </>
  );
  const layout = cn('flex w-full gap-4 p-4 text-start', children ? 'items-start' : 'items-center');
  if (!onClick) {
    return (
      <Tag aria-label={label} data-sheet-row="" className={layout}>
        {body}
      </Tag>
    );
  }
  return (
    <button
      type="button"
      role={role}
      aria-checked={role === 'radio' ? selected : undefined}
      aria-label={label}
      disabled={disabled}
      tabIndex={tabIndex}
      onClick={onClick}
      data-sheet-row=""
      className={cn(
        layout,
        'transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-50',
        selected ? 'bg-primary/[0.08]' : 'hover:bg-primary/[0.05] active:bg-primary/[0.08]',
      )}
    >
      {body}
    </button>
  );
}

/** The one thing to know, in a tinted card: a round tile and a line. */
export function SheetNote({
  icon: Icon,
  children,
  tone = 'primary',
  className,
}: {
  icon: AppIconComponent;
  children: React.ReactNode;
  tone?: 'primary' | 'warning';
  className?: string;
}) {
  const warning = tone === 'warning';
  return (
    <div
      className={cn(
        'flex items-center gap-4 rounded-2xl p-4',
        warning ? 'bg-[color-mix(in_srgb,var(--verification-warning,#FFC107)_10%,transparent)]' : 'bg-primary/10',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
          warning ? 'bg-[color-mix(in_srgb,var(--verification-warning,#FFC107)_18%,transparent)]' : 'bg-primary/[0.18]',
        )}
      >
        <Icon className="h-5 w-5" style={{ color: warning ? 'var(--verification-warning,#FFC107)' : 'var(--primary)' }} />
      </span>
      <span className="min-w-0 flex-1 text-base text-foreground">{children}</span>
    </div>
  );
}

/** One reason or step of an explaining screen (the chip intro's rows). */
export interface SheetReason {
  icon: AppIconComponent;
  title: string;
  caption: string;
  /** Already done: a check in the success colour in place of the icon. */
  done?: boolean;
  /** When it happens, small above the title ("Today", "Then"): the success
   *  screen's address check, where the steps are a timeline. */
  stage?: string;
}

/**
 * The reasons as one grouped card, so they read as a single answer (the
 * mobile SDKs' AskReasons). `numbered` wears each row's place on its tile,
 * where the order is the point (the address intro's three steps).
 */
export function SheetReasons({ reasons, numbered = false }: { reasons: SheetReason[]; numbered?: boolean }) {
  const t = useText();
  return (
    <SheetCard as="ol">
      {reasons.map((r, i) => (
        <li key={r.title} className="flex items-center gap-4 p-4">
          <SheetTile icon={r.done ? BadgeCheck : r.icon} tone={r.done ? 'success' : 'primary'}>
            {numbered ? <TileBadge n={i + 1} /> : null}
          </SheetTile>
          <span className="min-w-0 flex-1">
            {numbered ? <span className="sr-only">{`${i + 1}. `}</span> : null}
            {r.stage ? (
              <span
                className="mb-px block text-xs font-semibold leading-4"
                style={{ color: r.done ? SUCCESS : 'var(--muted-foreground)' }}
              >
                {r.stage}
              </span>
            ) : null}
            <span className="block text-base font-semibold text-foreground">
              {r.title}
              {r.done ? <span className="sr-only"> {t('common.doneMarker')}</span> : null}
            </span>
            <span className="mt-0.5 block text-sm text-muted-foreground">{r.caption}</span>
          </span>
        </li>
      ))}
    </SheetCard>
  );
}

/**
 * The chip intro's staggered entrance: each block rises in reading order,
 * 60ms apart (the shared `animate-slide-up`; reduced motion collapses it in
 * globals.css). Spread onto the block: `<div {...stagger(1)}>`.
 */
export function stagger(index: number): { className: string; style: React.CSSProperties } {
  return { className: 'animate-slide-up [animation-fill-mode:backwards]', style: { animationDelay: `${index * 60}ms` } };
}
