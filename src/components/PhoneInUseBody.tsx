'use client';

import React, { useEffect, useRef } from 'react';
import { CircleAlert, Loader2 } from './icons';
import { Button } from './ui/button';
import { DrawerDescription, DrawerTitle } from './ui/drawer';
import { SheetHero } from './SheetParts';
import { PhoneInUseAnimation } from './PhoneInUse';
import { useText } from '../i18n';
import { cn } from '../lib/utils';

// The house action shape (LeaveConfirm): full width, 48px, rounded.
const ACTION = 'h-12 w-full rounded-xl text-base font-medium';

/**
 * The computer's sheet while the phone has the flow (lib/phone-capture-sheet.ts):
 * the phone at work and "Use this computer instead", or, once that is pressed,
 * "Stop on your phone?" in the same sheet. The question reads as the leave
 * question does: the hero in its soft rings, then the question, the safe
 * choice first and the one that ends something in the error colour.
 */
export function PhoneInUseBody({
  confirming,
  ending,
  error,
  onAskToEnd,
  onKeep,
  onEnd,
}: {
  confirming: boolean;
  /** Ending the phone's session: the confirm button spins and nothing else may be pressed. */
  ending: boolean;
  /** Why ending it failed, shown under the buttons with the confirm button to try again. */
  error: string | null;
  onAskToEnd: () => void;
  onKeep: () => void;
  onEnd: () => void;
}) {
  const t = useText();
  // Focus follows the swap, onto the safe choice of each view.
  const keepRef = useRef<HTMLButtonElement>(null);
  const askRef = useRef<HTMLButtonElement>(null);
  const swapped = useRef(false);
  useEffect(() => {
    if (!swapped.current) { swapped.current = true; return; }
    (confirming ? keepRef : askRef).current?.focus();
  }, [confirming]);

  if (confirming) {
    return (
      <div data-phone-view="confirm" className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-1 animate-fade-in">
        <div>
          <SheetHero icon={CircleAlert} />
          <DrawerTitle className="mt-4 font-heading text-2xl font-semibold text-foreground">
            {t('handoff.capture.end.title')}
          </DrawerTitle>
          <DrawerDescription className="mt-1 text-base text-muted-foreground">
            {t('handoff.capture.end.description')}
          </DrawerDescription>
        </div>
        <div className="flex flex-col gap-2">
          <Button ref={keepRef} data-phone-action="keep" className={ACTION} onClick={onKeep} disabled={ending}>
            {t('handoff.capture.end.cancel')}
          </Button>
          <Button
            data-phone-action="end"
            variant="ghost"
            className={cn(ACTION, 'text-destructive hover:bg-destructive/10 hover:text-destructive')}
            onClick={onEnd}
            disabled={ending}
            aria-busy={ending || undefined}
          >
            {ending && <Loader2 className="me-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />}
            {t(ending ? 'handoff.capture.end.ending' : error ? 'common.tryAgain' : 'handoff.capture.end.confirm')}
          </Button>
        </div>
        {/* Ending, and why it did not work, announced as they happen. */}
        <p aria-live="polite" className="sr-only">
          {ending ? t('handoff.capture.end.ending') : ''}
        </p>
        {error && <p role="alert" className="text-center text-sm text-destructive">{error}</p>}
      </div>
    );
  }

  return (
    <div data-phone-view="inUse" className="flex min-h-0 flex-1 flex-col items-center gap-6 overflow-y-auto overscroll-contain px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 animate-fade-in">
      <PhoneInUseAnimation />
      <div className="flex max-w-sm flex-col items-center gap-2 text-center">
        <DrawerTitle className="font-heading text-2xl font-semibold text-foreground">
          {t('handoff.capture.inUse.title')}
        </DrawerTitle>
        <DrawerDescription className="text-base text-muted-foreground">
          {t('handoff.capture.inUse.description')}
        </DrawerDescription>
      </div>
      <Button ref={askRef} data-phone-action="ask" variant="outline" className={ACTION} onClick={onAskToEnd}>
        {t('handoff.capture.inUse.takeBack')}
      </Button>
    </div>
  );
}
