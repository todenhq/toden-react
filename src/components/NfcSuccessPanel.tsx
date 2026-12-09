'use client';

import React from 'react';
import { Button } from './ui/button';
import { Check, Nfc, TriangleAlert } from './icons';
import { NfcScannedSummary, type ChipHolder } from './NfcScannedSummary';
import { stagger } from './SheetParts';
import { useText } from '../i18n';

// ---------------------------------------------------------------------------
// "Chip read" (redesigned 2026-12-02, as the mobile SDKs' NfcSuccessPanel).
//
// On a phone the chip's OWN portrait leads when it can be shown: the issuing
// government's photo of the holder, a far stronger confirmation than a tick.
// Most chips store it in a format a browser or phone cannot decode, so the
// chip's mark at the same size is the ordinary case, and the one the builder
// preview shows. Laid out as the success screen is: the confirmation at the
// top, the action at the foot.
// ---------------------------------------------------------------------------

/** Portrait ring's diameter. Large enough to read a face at arm's length. */
const PORTRAIT = 140;
/** The space between the ring and the photo. */
const RING_GAP = 4;
/** The success mark overlapping its lower-right corner. */
const BADGE = 36;

export function NfcSuccessPanel({
  holder,
  documentWord = 'document',
  source = 'chip',
  portraitUrl,
  securityRead = true,
  onContinue,
  onRescan,
}: {
  /** What was read, shown back; null when nothing could be parsed. */
  holder: ChipHolder | null;
  /** The chosen ID as it reads mid-sentence ("passport"): "from your passport's secure chip". */
  documentWord?: string;
  source?: 'chip' | 'camera';
  portraitUrl?: string | null;
  /** False when the chip's security file could not be read. */
  securityRead?: boolean;
  onContinue: () => void;
  onRescan?: () => void;
}) {
  const t = useText();
  const outer = PORTRAIT + 2 * RING_GAP;
  const inner = PORTRAIT - 2 * RING_GAP;
  const s = [stagger(0), stagger(3), stagger(4), stagger(5), stagger(6), stagger(9)];

  return (
    <div className="flex min-h-full flex-1 flex-col justify-between gap-6">
      <div className="flex flex-col items-center pt-6">
        {/* Ringed, with the tick riding on it, so the screen says "read" and
            "this is who it says" at once. */}
        <div className={s[0]!.className} style={s[0]!.style}>
          <div
            className="relative flex items-center justify-center rounded-full border-2 border-[color-mix(in_srgb,var(--verification-success,#0DA211)_40%,transparent)]"
            style={{ width: outer, height: outer }}
          >
            {portraitUrl ? (
              <img
                src={portraitUrl}
                alt={t('nfc.success.photoAlt')}
                className="rounded-full bg-secondary object-cover"
                style={{ width: inner, height: inner }}
              />
            ) : (
              <span
                aria-hidden
                className="flex items-center justify-center rounded-full bg-primary/[0.08]"
                style={{ width: inner, height: inner }}
              >
                <Nfc className="h-12 w-12 text-primary" />
              </span>
            )}
            {/* Punched out of the portrait rather than floating over it. */}
            <span
              aria-hidden
              className="absolute bottom-0.5 end-0.5 flex items-center justify-center rounded-full border-[3px] border-background bg-[var(--verification-success,#0DA211)]"
              style={{ width: BADGE, height: BADGE }}
            >
              <Check className="h-[18px] w-[18px] text-white" />
            </span>
          </div>
        </div>

        <h2 className={`mt-6 text-center font-heading text-3xl font-semibold text-foreground ${s[1]!.className}`} style={s[1]!.style}>
          {t('nfc.success.title')}
        </h2>
        <p className={`mt-2 text-center text-base text-muted-foreground ${s[2]!.className}`} style={s[2]!.style}>
          {holder ? t('nfc.success.fromChip', { document: documentWord }) : t('nfc.success.read', { document: documentWord })}
        </p>

        {/* Said plainly rather than hidden: without the signed security file
            the chip data cannot be checked against the issuer, so the read is
            worth materially less, and only the person can retry it. */}
        {!securityRead ? (
          <div
            role="alert"
            className={`mt-4 flex w-full items-start gap-2 rounded-xl bg-[var(--verification-warning-light,#FFF1D6)] p-4 ${s[3]!.className}`}
            style={s[3]!.style}
          >
            <TriangleAlert aria-hidden className="h-[18px] w-[18px] shrink-0 text-[var(--verification-warning,#FFC107)]" />
            <span className="flex-1 text-sm text-foreground">
              {t('nfc.success.securityUnread')}
            </span>
          </div>
        ) : null}

        {/* What was read, shown back: the card the screen before the read
            shows, now with the chip's own values. */}
        {holder ? (
          <div className={`mt-8 w-full ${s[4]!.className}`} style={s[4]!.style}>
            <NfcScannedSummary holder={holder} source={source} />
          </div>
        ) : null}
      </div>

      <div className={`space-y-2 ${s[5]!.className}`} style={s[5]!.style}>
        <Button onClick={onContinue} className="h-12 w-full rounded-xl text-base font-medium">
          {t('common.continue')}
        </Button>
        {!securityRead && onRescan ? (
          <Button variant="ghost" onClick={onRescan} className="h-11 w-full rounded-xl text-sm font-medium">
            {t('nfc.success.scanAgain')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
