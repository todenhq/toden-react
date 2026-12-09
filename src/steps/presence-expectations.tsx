'use client';

import React from 'react';
import { BellRing, MapPinCheck, Radar } from '../components/icons';
import { SheetReasons, type SheetReason } from '../components/SheetParts';
import { useText, type TextFn } from '../i18n';

// The success screen's "address check active" block, drawn as the chip intro
// is (2026-12-02, as the mobile SDKs' PresenceBlocks): a live dot beside a
// sentence-case label (the check began the moment they submitted), a title
// and its sentence on the page, then the three steps as one soft grouped card
// with when each happens small above its title, the first already done.

const steps = (t: TextFn): SheetReason[] => [
  {
    icon: MapPinCheck,
    stage: t('address.presence.step1.stage'),
    title: t('address.presence.step1.title'),
    caption: t('address.presence.step1.caption'),
    // It has begun: the pin is saved.
    done: true,
  },
  {
    icon: Radar,
    stage: t('address.presence.step2.stage'),
    title: t('address.presence.step2.title'),
    caption: t('address.presence.step2.caption'),
  },
  {
    icon: BellRing,
    stage: t('address.presence.step3.stage'),
    title: t('address.presence.step3.title'),
    caption: t('address.presence.step3.caption'),
  },
];

export function PresenceExpectations() {
  const t = useText();
  return (
    <div className="text-start">
      <p className="flex items-center gap-2 text-[13px] font-semibold text-primary">
        <span aria-hidden className="relative flex h-2 w-2">
          <span className="absolute h-2 w-2 rounded-full bg-primary/60 animate-ping motion-reduce:animate-none" />
          <span className="relative h-2 w-2 rounded-full bg-primary" />
        </span>
        {t('address.presence.badge')}
      </p>
      <p className="mt-2 text-base font-semibold text-foreground">{t('address.presence.title')}</p>
      <p className="mt-0.5 text-base text-muted-foreground">{t('address.presence.description')}</p>
      <div className="mt-4">
        <SheetReasons reasons={steps(t)} />
      </div>
    </div>
  );
}
