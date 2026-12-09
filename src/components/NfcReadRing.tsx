'use client';

import React from 'react';
import { Nfc } from './icons';
import { nfcRingProgress, nfcStageLabel, type NfcReadStage } from '../lib/nfc-read-stages';
import { useText } from '../i18n';

// ---------------------------------------------------------------------------
// The chip read, once the chip is found (redesigned 2026-12-02 with the
// document scanner, as the mobile SDKs' NfcReadRing): one ring that fills as
// the read goes, the chip in its middle, and the current step in plain words.
// It replaced a checklist of ticks and spinners.
//
// On a phone this is what keeps a person from lifting the document mid-read:
// the ring keeps moving, and the words say to keep still. Once read, the ring
// closes in the success colour and the tick a captured side shows pops in its
// middle (styles/camera.css). The web draws it for the builder preview.
// ---------------------------------------------------------------------------

const SIZE = 168;
const STROKE = 6;
const R = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;

export function NfcReadRing({ stage }: { stage: NfcReadStage }) {
  const t = useText();
  const done = stage === 'done';
  const progress = nfcRingProgress(stage);
  const label = nfcStageLabel(stage, t);

  return (
    // A progress bar to a screen reader, its step said as it starts (the
    // live region): the read is otherwise invisible.
    <div
      role="progressbar"
      aria-label={t('nfc.read.label')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      aria-valuetext={label}
      className="flex flex-col items-center"
    >
      <div className="relative flex items-center justify-center" style={{ width: SIZE, height: SIZE }}>
        <svg width={SIZE} height={SIZE} className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" strokeWidth={STROKE} className="stroke-border" />
          {/* Eases to each step rather than jumping to it; quicker to close. */}
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            fill="none"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
            strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
            className="nfc-ring-arc"
            style={{
              stroke: done ? 'var(--verification-success,#0DA211)' : 'var(--primary)',
              transitionDuration: done ? '220ms' : '450ms',
            }}
          />
        </svg>
        {done ? (
          <span
            aria-hidden
            className="captured-tick-badge flex h-[72px] w-[72px] items-center justify-center rounded-full bg-[var(--verification-success,#0DA211)]"
          >
            <svg width={36} height={36} viewBox="0 0 24 24">
              <path d="M5 13l4 4L19 7" fill="none" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        ) : (
          <span aria-hidden className="flex h-[88px] w-[88px] items-center justify-center rounded-full bg-primary/[0.08]">
            <Nfc className="h-10 w-10 text-primary" />
          </span>
        )}
      </div>
      <p aria-live="polite" className="mt-6 text-center text-base font-semibold text-foreground">
        {label}
      </p>
      {done ? null : <p className="mt-1 text-center text-base text-muted-foreground">{t('nfc.read.keepStill')}</p>}
    </div>
  );
}
