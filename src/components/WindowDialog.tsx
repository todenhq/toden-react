'use client';

import React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useModalSurface } from '../lib/modal-surface';
import { usePortalHost } from '../lib/sdk-frame-context';
import { useThemeVars } from '../lib/theme-context';
import { cn } from '../lib/utils';

/**
 * The desktop shape of a question that is a bottom sheet on a phone: a small
 * dialog centred inside the SDK window, its scrim over only that window, as the
 * address book's questions open. "Leave verification?" and the document from
 * another country use it beside the house drawer (the useDesktopPointer test
 * picks which).
 */
export function WindowDialog({
  open,
  onOpenChange,
  role,
  onOpenAutoFocus,
  onCloseAutoFocus,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role?: 'dialog' | 'alertdialog';
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
  children: React.ReactNode;
}) {
  const surface = useModalSurface();
  const portalHost = usePortalHost();
  const themeVars = useThemeVars();
  // Inside the modal the window is the containing block; on a hosted page the
  // page is the window, so the dialog is fixed to the viewport instead.
  const place = surface ? 'absolute' : 'fixed';
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal container={surface ?? portalHost ?? undefined}>
        <DialogPrimitive.Overlay className={cn(place, 'inset-0 z-50 rounded-[inherit] bg-black/60 motion-safe:animate-fade-in')} />
        <DialogPrimitive.Content
          role={role}
          style={themeVars}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(
            'verification-root',
            place,
            'left-1/2 top-1/2 z-50 max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-[420px] -translate-x-1/2 -translate-y-1/2',
            'overflow-y-auto rounded-[var(--verification-radius-window,1rem)] border border-border bg-background p-6 text-foreground shadow-xl focus:outline-none',
            'motion-safe:animate-fade-in',
          )}
        >
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
