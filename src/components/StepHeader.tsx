'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { MoveLeft } from './icons';
import { Button } from './ui/button';
import { FlagMark } from './CountryFlag';
import { cn } from '../lib/utils';
import { useText } from '../i18n';
import { useStepHeaderSlot } from './step-header-slot';
import { useBackAvailable } from './opening-step';
import type { AnyCountry } from '../types/config';

interface StepHeaderProps {
  title: string;
  description?: string;
  /** A link after the description, on its line (the code screen's Change). */
  descriptionAction?: React.ReactNode;
  onBack?: () => void;
  /** When set, a country flag is shown beside the title (any ISO-2 code —
   *  CountryFlag falls back to the emoji flag for unbundled SVGs). */
  country?: AnyCountry;
  className?: string;
  /**
   * Opt-in: the title can take focus from code (`tabIndex={-1}`, never in the
   * Tab order), for a step that must put focus somewhere when the control
   * holding it goes away and nothing else can take it.
   */
  headingRef?: React.Ref<HTMLHeadingElement>;
}

export function StepHeader({ title, description, descriptionAction, onBack, country, className, headingRef }: StepHeaderProps) {
  // Inside the modal this renders in the header block (matching RN + Flutter);
  // outside it (standalone biometric re-auth) it renders inline as before. See
  // step-header-slot for why `null` renders nothing rather than falling back.
  const slot = useStepHeaderSlot();
  // Hidden on the flow's opening step (see opening-step.ts): a consent-less
  // flow opens on a step whose Back target is a screen it does not contain.
  const backAvailable = useBackAvailable();
  const t = useText();
  if (slot === null) return null;

  const content = (
    <div className={cn('flex items-start gap-3', className)}>
      {onBack && backAvailable && (
        <Button
          variant="ghost"
          size="icon"
          onClick={onBack}
          className="shrink-0 -ms-2 mt-0.5"
          aria-label={t('general.goBack')}
        >
          <MoveLeft className="h-5 w-5 rtl:-scale-x-100" />
        </Button>
      )}
      <div className="flex-1 min-w-0">
        {/* No title, no heading: a screen that names itself (the address
            intro) still gets the back arrow. */}
        {title || country ? (
          <div className="flex items-center gap-2">
            {title ? (
              <h2
                ref={headingRef}
                tabIndex={headingRef ? -1 : undefined}
                className="text-lg font-semibold leading-tight font-heading"
              >
                {title}
              </h2>
            ) : null}
            {/* Ringed in the flag's own colour, as the country lists draw it (2026-12-01). */}
            {country && <FlagMark code={country} size="title" title={country} />}
          </div>
        ) : null}
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">
            {description}
            {descriptionAction ? <> {descriptionAction}</> : null}
          </p>
        )}
      </div>
    </div>
  );

  return slot ? createPortal(content, slot) : content;
}
