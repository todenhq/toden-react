'use client';

import React, { useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Check, CircleAlert, CircleCheck, CircleX, FlaskConical, type AppIconComponent } from './icons';
import { Drawer, DrawerContent } from './ui/drawer';
import { WindowDialog } from './WindowDialog';
import { SheetCard, SheetCloseButton, SheetHero, SheetRow } from './SheetParts';
import { TEST_RESULT_TINTS } from './TestResultSheet';
import { useDesktopPointer } from '../lib/use-desktop-pointer';
import { cn } from '../lib/utils';
import type { TestIdTone } from '../lib/test-ids';

// The tester's "Test data" control at the end of a field's label row, and its
// sheet: the house sheet (the window's own sheet on a computer, the floating
// sheet on a phone) with the flask in its rings, a title and its line, then one
// row per outcome with its tint, its label and the value. Picking a row fills
// the field, closes the sheet and puts focus back in the field; nothing is
// submitted or sent. Shared by the ID number field (TestIdsPicker) and the
// phone and email fields (TestContactsPicker). The same as the React Native and
// Flutter SDKs.

/** Each tone's icon and tint: an icon and a word, never colour alone. */
const TONES: Record<TestIdTone, { Icon: AppIconComponent; tint: string }> = {
  success: { Icon: CircleCheck, tint: TEST_RESULT_TINTS.success },
  warning: { Icon: CircleAlert, tint: TEST_RESULT_TINTS.warning },
  danger: { Icon: CircleX, tint: TEST_RESULT_TINTS.error },
};

/** One row of the sheet, already in the flow's language. */
export interface TestDataRow {
  /** Unique within the list. */
  key: string;
  tone: TestIdTone;
  /** The outcome's label. */
  label: string;
  /** The value as shown: a number, an address. */
  value: string;
}

/**
 * Where a row shows its value: at the end in tabular monospace (a number), or
 * under the label as its caption (an address, too long for the end).
 */
export type TestDataValuePlacement = 'trailing' | 'caption';

/** What the sheet shows: its title and line, the rows, and the one in the field. */
export interface TestDataSheetContent<Row extends TestDataRow = TestDataRow> {
  title: string;
  body: string;
  rows: readonly Row[];
  /** The row the field holds now: it shows selected. */
  selectedKey: string | null;
  valuePlacement?: TestDataValuePlacement;
}

export function TestDataControl<Row extends TestDataRow>({
  controlLabel,
  sheet,
  onPick,
  field,
  testId,
}: {
  /** "Test data". */
  controlLabel: string;
  sheet: TestDataSheetContent<Row>;
  /** Puts the picked row's value in the field, as typing it would. */
  onPick: (row: Row) => void;
  /** The field, to take focus back once the sheet closes. */
  field: React.RefObject<HTMLElement | null>;
  /** The control's `data-testid`. */
  testId: string;
}) {
  const desktop = useDesktopPointer();
  const [open, setOpen] = useState(false);
  // A pick sends focus to the field once the sheet has closed; closing without one returns it here.
  const picked = useRef(false);
  const pick = (row: Row) => {
    onPick(row);
    setOpen(false);
    picked.current = true;
  };
  const toField = (event: Event) => {
    if (!picked.current) return;
    picked.current = false;
    event.preventDefault();
    field.current?.focus({ preventScroll: true });
  };
  const onOpenChange = (next: boolean) => {
    if (next) picked.current = false;
    setOpen(next);
  };
  const body = <TestDataSheetBody sheet={sheet} onPick={pick} onClose={() => setOpen(false)} />;
  // The flask and Test data as ever; with a test value in the field, the picked
  // outcome's icon follows them in its tint, as on the sheet's row (user,
  // 2026-12-12). The outcome is spoken with the control's name.
  const current = sheet.rows.find((row) => row.key === sheet.selectedKey) ?? null;
  const tone = current ? TONES[current.tone] : null;

  return (
    <>
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid={testId}
        data-test-data-tone={current?.tone}
        aria-label={current ? `${controlLabel}, ${current.label}` : undefined}
        className={cn(
          // A 32px pill inside a 44px touch target, pulled in by 8px top and bottom so
          // the label row keeps its height: the gap to the field is as it was.
          'relative -my-2 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-primary transition-colors',
          'hover:bg-primary/[0.05] active:bg-primary/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          'after:absolute after:-inset-1.5',
        )}
      >
        <FlaskConical className="h-3.5 w-3.5" aria-hidden />
        {controlLabel}
        {tone ? <tone.Icon className={cn('ms-0.5 h-3.5 w-3.5', tone.tint)} aria-hidden data-test-data-mark="" /> : null}
      </button>
      {desktop ? (
        <WindowDialog open={open} onOpenChange={onOpenChange} onCloseAutoFocus={toField}>
          {body}
        </WindowDialog>
      ) : (
        <Drawer open={open} direction="bottom" shouldScaleBackground={false} onOpenChange={onOpenChange}>
          <DrawerContent direction="bottom" className="max-h-[85%] sm:mx-auto sm:max-w-md" onCloseAutoFocus={toField}>
            <div data-sheet-body="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-1">
              {body}
            </div>
          </DrawerContent>
        </Drawer>
      )}
    </>
  );
}

/** The sheet's content. Exported for its tests (a portal does not render on the server). */
export function TestDataSheetBody<Row extends TestDataRow>({
  sheet,
  onPick,
  onClose,
}: {
  sheet: TestDataSheetContent<Row>;
  onPick: (row: Row) => void;
  onClose: () => void;
}) {
  const caption = sheet.valuePlacement === 'caption';
  return (
    <div className="space-y-5" data-testid="test-data-sheet">
      <div>
        <div className="flex items-start justify-between gap-4">
          <SheetHero icon={FlaskConical} />
          <SheetCloseButton onClick={onClose} />
        </div>
        <DialogPrimitive.Title className="mt-4 font-heading text-2xl font-semibold text-foreground">{sheet.title}</DialogPrimitive.Title>
        <DialogPrimitive.Description className="mt-1 text-base text-muted-foreground">{sheet.body}</DialogPrimitive.Description>
      </div>
      {/* One choice among them, the one in the field selected (user, 2026-12-12). */}
      <SheetCard role="radiogroup" label={sheet.title}>
        {sheet.rows.map((row) => {
          const { Icon, tint } = TONES[row.tone];
          const selected = row.key === sheet.selectedKey;
          const valueClass = cn('font-mono text-sm tabular-nums', selected ? 'text-foreground' : 'text-muted-foreground');
          return (
            <div key={row.key}>
              <SheetRow
                role="radio"
                selected={selected}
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
                title={row.label}
                caption={caption ? <span className="block break-all" data-test-data-value="">{row.value}</span> : undefined}
                label={`${row.label}, ${row.value}`}
                trailing={
                  <span aria-hidden className="flex shrink-0 items-center gap-2">
                    {caption ? null : (
                      <span className={valueClass} data-test-data-value="">
                        {row.value}
                      </span>
                    )}
                    <Check className={cn('h-4 w-4 text-primary', !selected && 'invisible')} />
                  </span>
                }
                onClick={() => onPick(row)}
              />
            </div>
          );
        })}
      </SheetCard>
    </div>
  );
}
