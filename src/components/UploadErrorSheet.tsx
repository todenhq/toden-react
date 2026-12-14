'use client';

import React, { useMemo, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { CircleAlert, FileText, RotateCcw, Timer, WifiOff, type AppIconComponent } from './icons';
import { Button } from './ui/button';
import { Drawer, DrawerContent } from './ui/drawer';
import { WindowDialog } from './WindowDialog';
import { SheetCloseButton, SheetHero } from './SheetParts';
import { useDesktopPointer } from '../lib/use-desktop-pointer';
import { cn } from '../lib/utils';
import { useText } from '../i18n';
import {
  createUploadErrorSheet,
  uploadErrorSheetView,
  type UploadErrorActions,
  type UploadErrorKind,
  type UploadErrorSheetState,
} from '../lib/upload-error';

// ---------------------------------------------------------------------------
// The upload error sheet: what every upload path opens when a document did not
// reach us (user, 2026-12-12: an upload lost to a dropped connection showed
// nothing). The house sheet: the window's own sheet on a computer, the drawer
// on a phone. The kind's icon in the error rings, the kind as the title
// (lib/upload-error.ts), what to do as its line, then Try again, which sends
// the same file, and Close, or Choose another file when the file itself is the
// problem. The pinned bar carries the close, as every sheet's.
//
// Closing changes nothing under it: the step keeps its file, its preview and a
// photo still waiting to save, so Try again needs no new pick. A MIRROR of the
// React Native SDK's components/UploadErrorSheet.tsx and Flutter's
// widgets/upload_error_sheet.dart.
// ---------------------------------------------------------------------------

/** The hero's glyph per kind: the same in React Native and Flutter. */
export const UPLOAD_ERROR_ICONS: Readonly<Record<UploadErrorKind, AppIconComponent>> = {
  offline: WifiOff,
  timeout: Timer,
  tooLarge: FileText,
  fileType: FileText,
  server: CircleAlert,
  other: CircleAlert,
};

const ACTION = 'h-12 w-full rounded-xl text-base font-medium';

export function UploadErrorSheet({
  state,
  onRetry,
  onSecondary,
  onClose,
}: {
  state: UploadErrorSheetState | null;
  onRetry: () => void;
  /** Close, or Choose another file (the view says which). */
  onSecondary: () => void;
  /** Closed by the bar's close, a drag, Escape or the scrim. */
  onClose: () => void;
}) {
  const desktop = useDesktopPointer();
  // The last state stays drawn while the sheet slides away.
  const shown = useRef<UploadErrorSheetState | null>(null);
  if (state) shown.current = state;
  const retryRef = useRef<HTMLButtonElement>(null);
  const focusRetry = (event: Event) => {
    event.preventDefault();
    // Without scrolling: the sheet starts below the window's foot (TestResultSheet.tsx).
    retryRef.current?.focus({ preventScroll: true });
  };
  const open = state !== null;
  const onOpenChange = (next: boolean) => {
    if (!next) onClose();
  };
  const body = shown.current ? (
    <UploadErrorSheetBody
      state={shown.current}
      retryRef={retryRef}
      onRetry={onRetry}
      onSecondary={onSecondary}
      onClose={onClose}
    />
  ) : null;

  if (desktop) {
    return (
      <WindowDialog open={open} role="alertdialog" onOpenChange={onOpenChange} onOpenAutoFocus={focusRetry}>
        {body}
      </WindowDialog>
    );
  }
  return (
    <Drawer open={open} direction="bottom" shouldScaleBackground={false} onOpenChange={onOpenChange}>
      <DrawerContent role="alertdialog" direction="bottom" className="max-h-[85%] sm:mx-auto sm:max-w-md" onOpenAutoFocus={focusRetry}>
        <div data-sheet-body="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-1">
          {body}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** The sheet's content. Exported for its tests (a portal does not render on the server). */
export function UploadErrorSheetBody({
  state,
  retryRef,
  onRetry,
  onSecondary,
  onClose,
}: {
  state: UploadErrorSheetState;
  retryRef?: React.Ref<HTMLButtonElement>;
  onRetry: () => void;
  onSecondary: () => void;
  onClose: () => void;
}) {
  const t = useText();
  const view = uploadErrorSheetView(state);
  return (
    <div className="space-y-6" data-testid="upload-error-sheet" data-kind={view.kind}>
      <div>
        <div className="flex items-start justify-between gap-4">
          <SheetHero icon={UPLOAD_ERROR_ICONS[view.kind]} tone="error" />
          <SheetCloseButton onClick={onClose} label={t('uploadError.close')} />
        </div>
        {/* The dialog's own title and description: the sheet's name and what a
            screen reader says as the alert opens. */}
        <DialogPrimitive.Title className="mt-4 font-heading text-2xl font-semibold text-foreground">
          {t(view.titleKey)}
        </DialogPrimitive.Title>
        <DialogPrimitive.Description className="mt-1 text-base text-muted-foreground">
          {view.message ?? t(view.messageKey)}
        </DialogPrimitive.Description>
      </div>
      <div className="flex flex-col gap-2">
        <Button ref={retryRef} type="button" data-upload-error="retry" className={cn(ACTION, 'gap-2')} onClick={onRetry}>
          {/* The retry arrow, as Flutter's (user, 2026-12-12). */}
          <RotateCcw className="h-4 w-4" aria-hidden />
          {t(view.primaryKey)}
        </Button>
        <Button
          type="button"
          variant="ghost"
          data-upload-error={view.secondary}
          className={cn(ACTION, view.secondary === 'close' && 'text-muted-foreground')}
          onClick={onSecondary}
        >
          {t(view.secondaryKey)}
        </Button>
      </div>
    </div>
  );
}

/**
 * A step's upload error sheet: `show(error, { retry, chooseAnother })` opens
 * it for a failed upload, and `sheet` is the element the step renders.
 */
export function useUploadErrorSheet(): {
  show: (error: unknown, actions: UploadErrorActions) => void;
  sheet: React.ReactElement;
} {
  const [state, setState] = useState<UploadErrorSheetState | null>(null);
  const controller = useMemo(() => createUploadErrorSheet(setState), []);
  const view = state ? uploadErrorSheetView(state) : null;
  const sheet = (
    <UploadErrorSheet
      state={state}
      onRetry={controller.retry}
      onSecondary={view?.secondary === 'chooseAnother' ? controller.chooseAnother : controller.close}
      onClose={controller.close}
    />
  );
  return { show: controller.show, sheet };
}
