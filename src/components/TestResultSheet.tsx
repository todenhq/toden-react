'use client';

import React, { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { CircleCheck, CircleDashed, CircleX, FlaskConical, Timer, X, type AppIconComponent } from './icons';
import { Button } from './ui/button';
import { Drawer, DrawerContent } from './ui/drawer';
import { WindowDialog } from './WindowDialog';
import { SheetCard, SheetHero, SheetCloseButton, SheetRadio, SheetRow } from './SheetParts';
import { useDesktopPointer } from '../lib/use-desktop-pointer';
import { cn } from '../lib/utils';
import { testResultTone, type TestResultChoice, type TestResultTone } from '../lib/test-result';
import { useText } from '../i18n';

// The tester's "Test result" sheet (lib/test-result-gate.ts): Continue on the
// flow's opening step opens it in Sandbox and Development while Core offers
// the picker and no pick was made this session, and the header's tester
// control opens it to change the pick (TestResultSheetHost). The house sheet: the window's
// own bottom sheet on a computer, the floating sheet on a phone. The flask in
// its rings, the title with the banner's amber "For testers" tag beside it so
// it reads as a tool for whoever is testing, then the four results as a
// grouped radio list and Continue. Which results it offers, and the one
// selected when it opens, is the environment's (testResultChoices: Sandbox has
// no Real result and opens on Approved; Development opens on Real result).

type Choice = TestResultChoice;

/** Each tint's text colour (lib/test-result.ts testResultTone): the rows' icons and the header control's dot. */
export const TEST_RESULT_TINTS: Record<TestResultTone, string> = {
  success: 'text-emerald-600 dark:text-emerald-400',
  warning: 'text-amber-600 dark:text-amber-400',
  error: 'text-red-600 dark:text-red-400',
  neutral: 'text-muted-foreground',
};

/** How each result is drawn. Each has an icon and a word, never colour alone. */
export const TEST_RESULT_CHOICES: Array<{ value: Choice; labelKey: string; Icon: AppIconComponent; tint: string }> = [
  { value: null, labelKey: 'testResult.option.real', Icon: CircleDashed, tint: TEST_RESULT_TINTS[testResultTone(null)] },
  { value: 'approved', labelKey: 'testResult.option.approved', Icon: CircleCheck, tint: TEST_RESULT_TINTS[testResultTone('approved')] },
  { value: 'review', labelKey: 'testResult.option.review', Icon: Timer, tint: TEST_RESULT_TINTS[testResultTone('review')] },
  { value: 'declined', labelKey: 'testResult.option.declined', Icon: CircleX, tint: TEST_RESULT_TINTS[testResultTone('declined')] },
];

export function TestResultSheet({
  open,
  choices,
  current,
  onClose,
  onContinue,
}: {
  open: boolean;
  /** The environment's choices (lib/test-result.ts testResultChoices). */
  choices: readonly Choice[];
  /**
   * The pick to select when it opens: the tester's current one when it is
   * opened from the banner to change it. Left out (or not one of `choices`),
   * the first choice is selected: the opening step's Continue, no pick yet.
   */
  current?: Choice;
  /** Closed without Continue (drag, close, Escape, the scrim). */
  onClose: () => void;
  onContinue: (pick: Choice) => void;
}) {
  const desktop = useDesktopPointer();
  const start = current !== undefined && choices.includes(current) ? current : (choices[0] ?? null);
  const [pick, setPick] = useState<Choice>(start);
  // Selected afresh each time it opens.
  useEffect(() => {
    if (open) setPick(start);
  }, [open, start]);
  const group = useRef<HTMLDivElement>(null);
  // Focus lands on the checked radio, as a radio group's does.
  const focusChecked = (event: Event) => {
    event.preventDefault();
    focusRadio(group.current, Math.max(0, choices.indexOf(start)));
  };
  const body = (
    <TestResultSheetBody
      choices={choices}
      pick={pick}
      onPick={setPick}
      group={group}
      onClose={onClose}
      onContinue={() => onContinue(pick)}
    />
  );
  const onOpenChange = (next: boolean) => {
    if (!next) onClose();
  };

  if (desktop) {
    return (
      <WindowDialog open={open} onOpenChange={onOpenChange} onOpenAutoFocus={focusChecked}>
        {body}
      </WindowDialog>
    );
  }
  return (
    <Drawer open={open} direction="bottom" shouldScaleBackground={false} onOpenChange={onOpenChange}>
      <DrawerContent direction="bottom" className="max-h-[85%] sm:mx-auto sm:max-w-md" onOpenAutoFocus={focusChecked}>
        <div data-sheet-body="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-1">
          {body}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** The sheet's content. Exported for its tests (a portal does not render on the server). */
export function TestResultSheetBody({
  choices,
  pick,
  onPick,
  group,
  onClose,
  onContinue,
}: {
  choices: readonly Choice[];
  pick: Choice;
  onPick: (pick: Choice) => void;
  group?: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
  onContinue: () => void;
}) {
  const t = useText();
  const title = t('testResult.title');
  const rows = choices.map((value) => TEST_RESULT_CHOICES.find((c) => c.value === value)!);
  const selected = Math.max(0, rows.findIndex((c) => c.value === pick));
  /** Picks a choice and moves focus to it, as a radio group does. */
  const choose = (index: number) => {
    onPick(rows[index]!.value);
    focusRadio(group?.current ?? null, index);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    choose((selected + step + rows.length) % rows.length);
  };

  return (
    <div className="space-y-5" data-testid="test-result-sheet">
      <div>
        <div className="flex items-start justify-between gap-4">
          <SheetHero icon={FlaskConical} />
          <SheetCloseButton onClick={onClose} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <DialogPrimitive.Title className="font-heading text-2xl font-semibold text-foreground">{title}</DialogPrimitive.Title>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
            <FlaskConical className="h-3 w-3" aria-hidden />
            {t('testResult.tag')}
          </span>
        </div>
        <DialogPrimitive.Description className="mt-1 text-base text-muted-foreground">{t('testResult.body')}</DialogPrimitive.Description>
      </div>
      <div ref={group} onKeyDown={onKeyDown}>
        <SheetCard role="radiogroup" label={title}>
          {rows.map(({ labelKey, Icon, tint }, index) => {
            const on = index === selected;
            return (
              <SheetRow
                key={labelKey}
                leading={
                  <span
                    aria-hidden
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,currentColor_14%,transparent)]',
                      tint,
                    )}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                }
                title={t(labelKey)}
                role="radio"
                selected={on}
                tabIndex={on ? 0 : -1}
                trailing={<SheetRadio on={on} />}
                onClick={() => choose(index)}
              />
            );
          })}
        </SheetCard>
      </div>
      <Button type="button" className="h-12 w-full" onClick={onContinue} data-testid="test-result-continue">
        {t('common.continue')}
      </Button>
    </div>
  );
}

/**
 * Moves focus to the group's radio at `index`. Without scrolling: on a
 * computer the sheet opens inside the verification window from below its
 * foot, and a plain focus() scrolled the whole window up to reach the radio
 * before the sheet had risen (user, 2026-12-12).
 */
function focusRadio(group: HTMLDivElement | null, index: number) {
  group?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[index]?.focus({ preventScroll: true });
}
