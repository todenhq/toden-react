'use client';

import React from 'react';
import { FlaskConical } from './icons';
import { cn } from '../lib/utils';
import { testResultTone } from '../lib/test-result';
import { useText } from '../i18n';
import { TEST_RESULT_CHOICES, TEST_RESULT_TINTS } from './TestResultSheet';
import { useTestResultSheet } from './TestResultSheetHost';

/**
 * The tester's control in the header's capsule (2026-12-12): the flask, as on
 * the sheet's hero, with a dot at its corner in the pick's tint (green
 * Approved, amber In review, red Declined, neutral Real result; the sheet's
 * rows wear the same). It opens the Test result sheet in change mode. Shown
 * only while the picker is offered, after a pick, before the submission
 * (lib/test-result.ts testResultControlShown). The same size and states as
 * its neighbours; the capsule's highlight is its hover.
 */
export function TestResultControl() {
  const t = useText();
  const opener = useTestResultSheet();
  const control = opener?.control;
  if (!opener || !control) return null;
  const choice = TEST_RESULT_CHOICES.find((c) => c.value === control.pick) ?? TEST_RESULT_CHOICES[0]!;
  const tone = testResultTone(control.pick);
  return (
    <button
      type="button"
      onClick={opener.change}
      aria-haspopup="dialog"
      aria-label={t('testResult.change', { result: t(choice.labelKey) })}
      data-testid="test-result-control"
      data-tone={tone}
      className="relative flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none"
    >
      <FlaskConical className="h-4 w-4" aria-hidden />
      <span
        aria-hidden
        className={cn(
          'absolute right-1 top-1 h-2 w-2 rounded-full bg-current ring-2 ring-background',
          TEST_RESULT_TINTS[tone],
        )}
      />
    </button>
  );
}
