'use client';

import React from 'react';
import { MapPinned } from '../../components/icons';
import { Button } from '../../components/ui/button';
import { useText } from '../../i18n';

// Stands in for the label while the sentence is translated, so the label can
// be drawn in its own weight wherever the translation puts it.
const SLOT = '\u0001';

interface LabelDecisionRowProps {
  /** The picked address line under question. */
  label: string;
  onKeep: () => void;
  onAdopt: () => void;
}

/**
 * The keep/update decision after a pin move (user decision 2026-08-30): a
 * picked address is never silently replaced by a reverse geocode, and never
 * silently kept against the applicant's wishes either — they choose. Rendered
 * on the pin step only while the question is open (shouldAskLabelDecision).
 */
export function LabelDecisionRow({ label, onKeep, onAdopt }: LabelDecisionRowProps) {
  const t = useText();
  const [before, after = ''] = t('address.labelDecision.body', { label: SLOT }).split(SLOT);
  return (
    <div className="space-y-3 rounded-xl border border-primary/25 bg-primary/[0.05] px-3.5 py-3">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
          <MapPinned className="h-4 w-4 text-primary" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold">{t('address.labelDecision.title')}</p>
          <p className="text-xs leading-snug text-muted-foreground">
            {before}
            <span className="font-medium text-foreground">{label}</span>
            {after}
          </p>
        </div>
      </div>
      <div className="flex gap-2 ps-11">
        <Button onClick={onKeep} className="h-8 rounded-lg px-3 text-xs font-medium">
          {t('address.labelDecision.keep')}
        </Button>
        <Button variant="outline" onClick={onAdopt} className="h-8 rounded-lg px-3 text-xs font-medium">
          {t('address.labelDecision.adopt')}
        </Button>
      </div>
    </div>
  );
}
