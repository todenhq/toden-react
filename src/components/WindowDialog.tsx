'use client';

import React from 'react';
import { Drawer, DrawerContent } from './ui/drawer';

/**
 * A question on a computer: the verification window's own bottom sheet (user,
 * 2026-12-11). It rises from the window's bottom, as wide as the window, its
 * scrim over only the window, and drags down to close as a phone's sheet does
 * (ui/drawer.tsx DrawerContent places a bottom sheet in the window on a
 * computer). "Leave verification?", the document from another country, the
 * camera chooser and the sample documents open in it beside the phone's sheet
 * (the useDesktopPointer test picks which). It used to be a small dialog
 * centred in the window.
 *
 * Its body pads 24 at the sides, so a grouped card inside runs to the sheet's
 * edges (`data-sheet-body`).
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
  return (
    <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <DrawerContent
        role={role}
        onOpenAutoFocus={onOpenAutoFocus}
        onCloseAutoFocus={onCloseAutoFocus}
        data-window-sheet=""
      >
        <div data-sheet-body="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6 pt-1">
          {children}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
