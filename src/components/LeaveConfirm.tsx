'use client';

import React, { useRef } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Button } from './ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from './ui/drawer';
import { WindowDialog } from './WindowDialog';
import { SheetHero } from './SheetParts';
import { CircleAlert } from './icons';
import { useText } from '../i18n';
import { leaveDescriptionKey } from '../lib/leave-confirm';
import { useDesktopPointer } from '../lib/use-desktop-pointer';
import { cn } from '../lib/utils';

const ACTION = 'h-12 w-full rounded-xl text-base font-medium';

/**
 * "Leave verification?", asked before the flow closes mid-verification
 * (lib/leave-confirm.ts says when). A bottom sheet on a phone, the house
 * drawer as every picker opens; a small dialog centred inside the SDK window
 * on a desktop, as the address book's questions open (the same
 * useDesktopPointer test).
 *
 * Keep going is the default and the safe answer: it holds the focus when the
 * question opens, and Escape, a tap on the backdrop and a swipe down all mean
 * it. Leave closes the flow as its X always did. Nothing under the question is
 * touched while it is up, so a live camera keeps running.
 */
export function LeaveConfirm({
  open,
  resumable,
  onStay,
  onLeave,
}: {
  open: boolean;
  /** Their progress is saved and they can come back to finish. */
  resumable: boolean;
  onStay: () => void;
  onLeave: () => void;
}) {
  const desktop = useDesktopPointer();
  const stayRef = useRef<HTMLButtonElement>(null);
  const focusStay = (event: Event) => {
    event.preventDefault();
    // Without scrolling: the sheet starts below the window's foot, and a plain
    // focus() scrolled the whole window to reach it (TestResultSheet.tsx).
    stayRef.current?.focus({ preventScroll: true });
  };

  if (desktop) {
    return (
      <WindowDialog open={open} role="alertdialog" onOpenChange={(next) => !next && onStay()} onOpenAutoFocus={focusStay}>
        <LeaveConfirmBody shape="dialog" resumable={resumable} stayRef={stayRef} onStay={onStay} onLeave={onLeave} />
      </WindowDialog>
    );
  }
  return (
    // No background scaling: it opens over the flow's own window.
    <Drawer open={open} direction="bottom" shouldScaleBackground={false} onOpenChange={(next) => !next && onStay()}>
      <DrawerContent role="alertdialog" direction="bottom" className="max-h-[85%]" onOpenAutoFocus={focusStay}>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-1">
          <LeaveConfirmBody shape="sheet" resumable={resumable} stayRef={stayRef} onStay={onStay} onLeave={onLeave} />
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/**
 * The question and its two answers. Stacked full width for a thumb, Keep going
 * on top; on a desktop side by side, Keep going on the right where a mouse
 * expects the main action. Exported for its tests (a portal does not render
 * on the server).
 */
export function LeaveConfirmBody({
  shape,
  resumable,
  stayRef,
  onStay,
  onLeave,
}: {
  shape: 'sheet' | 'dialog';
  resumable: boolean;
  stayRef?: React.Ref<HTMLButtonElement>;
  onStay: () => void;
  onLeave: () => void;
}) {
  const t = useText();
  const Title = shape === 'dialog' ? DialogPrimitive.Title : DrawerTitle;
  const Description = shape === 'dialog' ? DialogPrimitive.Description : DrawerDescription;
  return (
    <div className="space-y-6">
      {/* The chip intro's opening (2026-12-02, as the mobile SDKs): the hero
          in its soft rings, then the question and its line, left-aligned. */}
      <div>
        <SheetHero icon={CircleAlert} />
        <Title className="mt-4 font-heading text-2xl font-semibold text-foreground">{t('general.leave.title')}</Title>
        <Description className="mt-1 text-base text-muted-foreground">{t(leaveDescriptionKey(resumable))}</Description>
      </div>
      <div className={shape === 'dialog' ? 'flex flex-row-reverse gap-3 [&>*]:flex-1' : 'flex flex-col gap-2'}>
        <Button ref={stayRef} data-leave="stay" className={ACTION} onClick={onStay}>
          {t('general.leave.stay')}
        </Button>
        <Button
          data-leave="leave"
          variant="ghost"
          className={cn(ACTION, 'text-destructive hover:bg-destructive/10 hover:text-destructive')}
          onClick={onLeave}
        >
          {t('general.leave.confirm')}
        </Button>
      </div>
    </div>
  );
}
