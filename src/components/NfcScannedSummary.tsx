'use client';

import React from 'react';
import { IdCard, User, type AppIconComponent } from './icons';
import { SheetCard, SheetTile } from './SheetParts';
import { useText } from '../i18n';

// ---------------------------------------------------------------------------
// The document's details, shown back for checking against the printed page:
// before the read what the camera read, after it what the chip holds (the
// mobile SDKs' NfcScannedSummary).
//
// Name and document number only: they are what a person checks; the dates
// were noise on a screen whose job is "is this the right document, yes or no".
//
// Drawn as the chip intro's grouped card (2026-12-02): one soft card, a round
// tinted tile leading each row, a hairline between rows, so the step's
// screens read as one. Each row says its label above its value, and is one
// item to a screen reader ("Name, ...").
// ---------------------------------------------------------------------------

export interface ChipHolder {
  firstName?: string;
  lastName?: string;
  documentNumber: string;
}

interface Row {
  icon: AppIconComponent;
  label: string;
  value: string;
  /** Evenly spaced figures, to check a number digit by digit. */
  figures?: boolean;
}

export function NfcScannedSummary({
  holder,
  source = 'camera',
}: {
  holder: ChipHolder;
  /** Where the details came from: the photo page before the read, the chip after. */
  source?: 'camera' | 'chip';
}) {
  const t = useText();
  const name = [holder.firstName, holder.lastName].filter(Boolean).join(' ');
  const rows: Row[] = [
    ...(name ? [{ icon: User, label: source === 'chip' ? t('nfc.summary.nameOnChip') : t('nfc.summary.name'), value: name }] : []),
    { icon: IdCard, label: t('nfc.summary.documentNumber'), value: holder.documentNumber, figures: true },
  ];
  return (
    <SheetCard as="ul" className="w-full">
      {rows.map((row) => (
        <li key={row.label} aria-label={t('nfc.summary.row', { label: row.label, value: row.value })} className="flex items-center gap-4 p-4">
          <SheetTile icon={row.icon} />
          <span aria-hidden className="min-w-0 flex-1">
            <span className="block text-sm text-muted-foreground">{row.label}</span>
            <span className={`mt-0.5 block text-base font-semibold text-foreground ${row.figures ? 'tracking-[1px] tabular-nums' : ''}`}>
              {row.value}
            </span>
          </span>
        </li>
      ))}
    </SheetCard>
  );
}
