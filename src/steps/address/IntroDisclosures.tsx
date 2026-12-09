'use client';

import React, { useState } from 'react';
import { ChevronDown, CircleHelp, ShieldCheck, SlidersHorizontal } from '../../components/icons';
import { cn } from '../../lib/utils';
import { SheetTile } from '../../components/SheetParts';
import { useText, type TextFn } from '../../i18n';

/**
 * The intro screen's three plain-language disclosures (the OkHi-patterned
 * consent copy a data protection review asks to see), as a SMOOTHLY animated
 * single-open accordion — the grid-rows technique, since native <details>
 * cannot animate height. Split from AddressIntroGate per the 200-line rule.
 */
const disclosuresFor = (
  background: boolean,
  t: TextFn,
): Array<{ Icon: typeof CircleHelp; title: string; body: string }> => [
  {
    Icon: CircleHelp,
    title: t('address.intro.howItWorks.title'),
    body: t(background ? 'address.intro.howItWorks.body.background' : 'address.intro.howItWorks.body'),
  },
  {
    Icon: SlidersHorizontal,
    title: t('address.intro.control.title'),
    body: t('address.intro.control.body'),
  },
  {
    Icon: ShieldCheck,
    title: t('address.intro.privacy.title'),
    body: t('address.intro.privacy.body'),
  },
];

export function IntroDisclosures({
  background = false,
}: {
  /** The workflow opts into OS geofencing: the copy says the app can be closed. */
  background?: boolean;
}) {
  const t = useText();
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const DISCLOSURES = disclosuresFor(background, t);
  return (
    // The chip intro's soft grouped card (2026-12-02, as the mobile SDKs):
    // no border, a hairline between rows, a round tinted tile per row.
    <div className="divide-y divide-border overflow-hidden rounded-2xl bg-surface-soft">
      {DISCLOSURES.map(({ Icon, title, body }, i) => {
        const open = openIdx === i;
        return (
          <div key={title}>
            <button
              type="button"
              onClick={() => setOpenIdx(open ? null : i)}
              aria-expanded={open}
              className="flex w-full items-center gap-4 p-4 text-start transition-colors hover:bg-primary/[0.04] active:bg-primary/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <SheetTile icon={Icon} />
              <span className="min-w-0 flex-1 text-base font-semibold text-foreground">{title}</span>
              <ChevronDown
                aria-hidden
                className={cn(
                  'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-out',
                  open && 'rotate-180',
                )}
              />
            </button>
            <div
              className={cn(
                'grid transition-[grid-template-rows] duration-300 ease-out',
                open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
              )}
            >
              <div className="overflow-hidden">
                <p
                  className={cn(
                    'pb-4 ps-[4.5rem] pe-4 text-base leading-relaxed text-muted-foreground transition-opacity duration-300',
                    open ? 'opacity-100' : 'opacity-0',
                  )}
                >
                  {body}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
