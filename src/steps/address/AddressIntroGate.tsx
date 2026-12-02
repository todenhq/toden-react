'use client';

import React from 'react';
import { BellRing, MapPinCheck, MapPinHouse, Radar } from '../../components/icons';
import { Button } from '../../components/ui/button';
import { StepHeader } from '../../components/StepHeader';
import { IntroDisclosures } from './IntroDisclosures';
import { SheetHero, SheetReasons, stagger, type SheetReason } from '../../components/SheetParts';
import { cn } from '../../lib/utils';
import { useVerificationContext } from '../../context/VerificationContext';
import { useVerificationConfig } from '../../context/VerificationConfigContext';
import type { VerificationStep } from '../../types/config';
import { useText, type TextFn } from '../../i18n';
import { showsPresencePromise } from '../../lib/presence-promise';

/**
 * The presence "how it works" screen, shown once before the address flow's
 * first step. Laid out as the chip intro is (components/NfcIntro.tsx;
 * 2026-12-02, as the mobile SDKs): the hero in its soft rings, a left-aligned
 * title and its line, the three steps as one soft grouped card with their
 * numbers on the tiles (the order is the point), then the disclosures and the
 * button, coming in one after another. The old header band, eyebrow pill and
 * stage labels are gone, so `address.intro.badge` and the `stepN.stage` texts
 * are retired.
 */
// The second step's caption depends on which tier the org runs. With
// background geofencing on, the "allow all the time" prompt is coming, and
// OkHi's integration guidance is to say so ONCE, up front, beside the
// education — not to surprise the person with it after capture.
const stepsFor = (background: boolean, t: TextFn): SheetReason[] => [
  { icon: MapPinHouse, title: t('address.intro.step1.title'), caption: t('address.intro.step1.caption') },
  {
    icon: Radar,
    title: t('address.intro.step2.title'),
    caption: t(background ? 'address.intro.step2.caption.background' : 'address.intro.step2.caption'),
  },
  { icon: BellRing, title: t('address.intro.step3.title'), caption: t('address.intro.step3.caption') },
];

export function useAddressIntroGate(
  step: VerificationStep,
  firstStep: VerificationStep,
  /** Back from the intro, as the step under it goes back. */
  onBack?: () => void,
): React.ReactElement | null {
  const { state, dispatch } = useVerificationContext();
  const config = useVerificationConfig();
  const t = useText();
  // Only in the builder preview: a browser flow starts no presence watch
  // (lib/presence-promise.ts), so the primer would promise a check that never runs.
  const presence = showsPresencePromise(config);
  // Background monitoring is on unless the workflow turns it off.
  const background = config.addressCollection?.presence?.background !== false;
  if (step !== firstStep || !presence || state.addressIntroSeen) return null;

  return (
    <div className="space-y-6">
      {/* The header's back arrow, with no title: the intro's own title says
          what the step is (user, 2026-12-02: the step had no way back; the
          mobile SDKs draw the same). */}
      <StepHeader title="" onBack={onBack} />
      <div>
        <div {...stagger(0)}>
          <SheetHero icon={MapPinCheck} className="mt-4" />
        </div>
        <div {...stagger(2)}>
          <h3 className="mt-4 font-heading text-2xl font-semibold text-foreground">{t('address.intro.title')}</h3>
          <p className="mt-1 text-base text-muted-foreground">{t('address.intro.description')}</p>
        </div>
        <div className={cn('mt-6', stagger(4).className)} style={stagger(4).style}>
          <SheetReasons reasons={stepsFor(background, t)} numbered />
        </div>
      </div>

      <div className={cn('space-y-6', stagger(6).className)} style={stagger(6).style}>
        <IntroDisclosures background={background} />

        <Button
          onClick={() => dispatch({ type: 'SET_ADDRESS_INTRO_SEEN' })}
          className="h-12 w-full rounded-xl text-base font-medium"
        >
          {t('address.intro.start')}
        </Button>
      </div>
    </div>
  );
}
