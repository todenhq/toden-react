'use client';

import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Check, Smartphone } from './icons';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { useVerificationContext } from '../context/VerificationContext';
import { useDesktopDevice } from '../lib/use-desktop-device';
import { phoneCaptureDescriptionKey, phoneCaptureOffered, type PhoneCaptureStep } from '../lib/phone-capture';
import { usePhoneCaptureRun } from '../lib/phone-capture-context';
import { useText } from '../i18n';
import { cn } from '../lib/utils';

// How long "Your phone session was ended. Carry on here." stays under the offer.
const ENDED_NOTE_MS = 6000;

// The QR code and its library load only when someone asks for the phone.
const PhoneCaptureSheet = lazy(() => import('./PhoneCaptureSheet'));

/**
 * "Use your phone instead", under a capture step's own action on a desktop or
 * laptop (lib/phone-capture.ts). Renders nothing on a phone or tablet, in the
 * builder's preview, on a flow that is itself a capture phone's, or when the
 * workflow or integrator switched handoff off (`deviceHandoff: false`).
 */
export function PhoneCaptureOffer({ step, className }: { step: PhoneCaptureStep; className?: string }) {
  const config = useVerificationConfig();
  const { state } = useVerificationContext();
  const onCapturePhone = usePhoneCaptureRun() !== null;
  const t = useText();
  // Known only after mount: the server render assumes a phone and offers nothing.
  const desktop = useDesktopDevice();
  const [open, setOpen] = useState(false);
  // The phone's session was ended from the sheet: said here for a moment.
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    if (!ended) return undefined;
    const timer = setTimeout(() => setEnded(false), ENDED_NOTE_MS);
    return () => clearTimeout(timer);
  }, [ended]);

  const offered = phoneCaptureOffered({
    desktop,
    deviceHandoff: config.deviceHandoff,
    previewMode: config.previewMode,
    onCapturePhone,
    sessionId: state.sessionId,
  });
  if (!offered) return null;

  // What the choice means, under it: the phone takes the photos, and this
  // screen carries on by itself (user, 2026-12-11). The sheet's own line, so
  // it reads the same before and after it is opened.
  const descriptionId = `phone-capture-${step}-description`;
  return (
    <>
      <div className={cn('mx-auto flex max-w-sm flex-col items-center text-center', className)}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-describedby={descriptionId}
          className={cn(
            'flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium text-muted-foreground transition-colors',
            'hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          )}
        >
          <Smartphone className="h-4 w-4" aria-hidden />
          {t('handoff.capture.offer')}
        </button>
        <p id={descriptionId} className="-mt-1 px-4 text-xs leading-5 text-muted-foreground">
          {t(phoneCaptureDescriptionKey(step))}
        </p>
        {/* Always in the page, so the note is announced when it appears. */}
        <p role="status" aria-live="polite">
          {ended && (
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary animate-fade-in">
              <Check className="h-3.5 w-3.5" aria-hidden />
              {t('handoff.capture.ended.note')}
            </span>
          )}
        </p>
      </div>
      {open && (
        <Suspense fallback={null}>
          <PhoneCaptureSheet step={step} onClosed={() => setOpen(false)} onEnded={() => setEnded(true)} />
        </Suspense>
      )}
    </>
  );
}
