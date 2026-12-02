'use client';

import React from 'react';
import * as Flags from 'country-flag-icons/react/3x2';
import { cn } from '../lib/utils';
import { FLAG_ACCENTS } from '../lib/flag-accents.generated';

type FlagComponent = React.ComponentType<{
  title?: string;
  preserveAspectRatio?: string;
  className?: string;
}>;

// The full ISO SVG flag set (same as the dashboard's CountryFlag). Global
// Documents let the country-select step render ANY of ~200 countries, so a
// curated subset would drop to the emoji fallback for most of them — importing
// the whole set keeps every flag a real, circular SVG.
const FLAGS = Flags as unknown as Record<string, FlagComponent>;

/** Flag country code for a money-question currency (XOF → Côte d'Ivoire).
 *  Most ISO-4217 codes derive as their first two letters (JPY→JP, INR→IN);
 *  the map covers the ones that don't. */
export function currencyFlagCode(currency: string): string {
  const map: Record<string, string> = {
    NGN: 'NG', USD: 'US', GHS: 'GH', KES: 'KE', ZAR: 'ZA', XOF: 'CI', EUR: 'EU', GBP: 'GB',
    XAF: 'CM', XCD: 'AG', ANG: 'CW', CHF: 'CH',
  };
  return map[currency.toUpperCase()] ?? currency.slice(0, 2).toUpperCase();
}

interface CountryFlagProps {
  code: string | null | undefined;
  className?: string;
  title?: string;
}

export function CountryFlag({ code, className, title }: CountryFlagProps) {
  if (!code) return null;
  const upper = code.toUpperCase();
  const Flag = FLAGS[upper];
  if (!Flag) {
    // A code outside the bundled SVG set (the server catalogue can grow)
    // degrades to the emoji flag INSIDE the same circular badge, so fallbacks
    // stay visually consistent with the SVG flags around them.
    if (!/^[A-Z]{2}$/.test(upper)) return null;
    const emoji = String.fromCodePoint(...[...upper].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
    return (
      <span
        role={title ? 'img' : undefined}
        aria-label={title}
        aria-hidden={title ? undefined : true}
        className={cn(
          'inline-flex items-center justify-center overflow-hidden rounded-full bg-muted shadow-[inset_0_0_0_1px_rgba(0,0,0,0.06)] shrink-0 aspect-square leading-none',
          className,
        )}
      >
        <span aria-hidden className="block scale-[1.6] text-[0.6em]">
          {emoji}
        </span>
      </span>
    );
  }

  return (
    <span
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      aria-label={title}
      className={cn(
        'inline-block overflow-hidden rounded-full bg-muted shadow-[inset_0_0_0_1px_rgba(0,0,0,0.06)] shrink-0 aspect-square',
        className,
      )}
    >
      <Flag
        title={title}
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full block object-cover"
      />
    </span>
  );
}

/** The flag's accent colour (`#rrggbb`), or null for a code with none. */
export function flagAccentOf(code: string | null | undefined): string | null {
  return (code && FLAG_ACCENTS[code.toUpperCase()]) || null;
}

const MARK_SIZES = {
  // Beside a step title (2026-12-01).
  title: { ring: 'h-7 w-7 border-[3px]', flag: 'h-full w-full' },
  lg: { ring: 'h-[72px] w-[72px] border-[5px]', flag: 'h-full w-full' },
  md: { ring: 'h-11 w-11 border-4', flag: 'h-full w-full' },
  ms: { ring: 'h-9 w-9 border-[3px]', flag: 'h-full w-full' },
  // The country summary row ("Your ID was issued in").
  // 48 with the ring, so the flag inside stays the 40 it was before it.
  row: { ring: 'h-12 w-12 border-4', flag: 'h-full w-full' },
  sm: { ring: 'h-8 w-8 border-[3px]', flag: 'h-full w-full' },
  xs: { ring: 'h-6 w-6 border-2', flag: 'h-full w-full' },
} as const;

/**
 * A flag as the country lists draw it, the way the bank list draws a bank
 * (BankLogo.tsx, user request 2026-12-01): the flag fills a circle, and
 * around it, touching it, runs a thick ring in the flag's own accent
 * (lib/flag-accents.generated.ts) at 55%, so it reads as the country's colour
 * and frames the flag rather than competing. `lg` (72px) as a sheet's hero
 * (the document from another country), `md` (44px) in a list, `ms` (36px)
 * in the sheet's comparison of two countries, `sm` (32px) in a field, `xs`
 * (24px) leading a button's label. A country with no accent is ringed in the
 * organisation's colour.
 */
export function FlagMark({ code, size = 'md', title }: { code: string | null | undefined; size?: keyof typeof MARK_SIZES; title?: string }) {
  if (!code) return null;
  const accent = flagAccentOf(code);
  return (
    <span
      className={cn('inline-flex shrink-0 overflow-hidden rounded-full', !accent && 'border-primary/55', MARK_SIZES[size].ring)}
      style={accent ? { borderColor: `${accent}8c` } : undefined}
    >
      <CountryFlag code={code} className={MARK_SIZES[size].flag} title={title} />
    </span>
  );
}
