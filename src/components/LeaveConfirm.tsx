'use client';

import React, { useRef } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Button } from './ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from './ui/drawer';
import { useText } from '../i18n';
import { leaveDescriptionKey } from '../lib/leave-confirm';
import { useModalSurface } from '../lib/modal-surface';
import { usePortalHost } from '../lib/sdk-frame-context';
import { useThemeVars } from '../lib/theme-context';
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
    stayRef.current?.focus();
  };

  if (desktop) {
    return (
      <LeaveDialog open={open} onStay={onStay} onOpenAutoFocus={focusStay}>
        <LeaveConfirmBody shape="dialog" resumable={resumable} stayRef={stayRef} onStay={onStay} onLeave={onLeave} />
      </LeaveDialog>
    );
  }
  return (
    // No background scaling: it opens over the flow's own window.
    <Drawer open={open} direction="bottom" shouldScaleBackground={false} onOpenChange={(next) => !next && onStay()}>
      <DrawerContent role="alertdialog" direction="bottom" onOpenAutoFocus={focusStay}>
        <div className="px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5">
          <LeaveConfirmBody shape="sheet" resumable={resumable} stayRef={stayRef} onStay={onStay} onLeave={onLeave} />
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** The desktop dialog: centred inside the SDK window, its scrim over only that window. */
function LeaveDialog({
  open,
  onStay,
  onOpenAutoFocus,
  children,
}: {
  open: boolean;
  onStay: () => void;
  onOpenAutoFocus: (event: Event) => void;
  children: React.ReactNode;
}) {
  const surface = useModalSurface();
  const portalHost = usePortalHost();
  const themeVars = useThemeVars();
  // Inside the modal the window is the containing block; on a hosted page the
  // page is the window, so the dialog is fixed to the viewport instead.
  const place = surface ? 'absolute' : 'fixed';
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onStay()}>
      <DialogPrimitive.Portal container={surface ?? portalHost ?? undefined}>
        <DialogPrimitive.Overlay className={cn(place, 'inset-0 z-50 rounded-[inherit] bg-black/60 motion-safe:animate-fade-in')} />
        <DialogPrimitive.Content
          role="alertdialog"
          style={themeVars}
          onOpenAutoFocus={onOpenAutoFocus}
          className={cn(
            'verification-root',
            place,
            'left-1/2 top-1/2 z-50 max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-[420px] -translate-x-1/2 -translate-y-1/2',
            'overflow-y-auto rounded-2xl border border-border bg-background p-6 text-foreground shadow-xl focus:outline-none',
            'motion-safe:animate-fade-in',
          )}
        >
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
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
    <div className="space-y-5">
      <div className={cn('space-y-1.5', shape === 'sheet' && 'text-center')}>
        <Title className="font-heading text-lg font-bold leading-7 text-foreground">{t('general.leave.title')}</Title>
        <Description className="text-sm text-muted-foreground">{t(leaveDescriptionKey(resumable))}</Description>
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
