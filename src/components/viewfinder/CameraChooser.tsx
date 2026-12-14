'use client';

import React, { useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Camera, Check, SwitchCamera, X } from '../icons';
import { WindowDialog } from '../WindowDialog';
import { useDesktopPointer } from '../../lib/use-desktop-pointer';
import { Drawer, DrawerContent } from '../ui/drawer';
import { SheetCard, SheetHero, SheetCloseButton, SheetRow } from '../SheetParts';
import { cn } from '../../lib/utils';
import { useText } from '../../i18n';
import { offersCameraChoice, type CameraOption } from '../../lib/camera-choice';
import { GLASS_CLASSES, IMMERSIVE_GLASS } from './immersive-glass';
import { CAPTION_GAP, CAPTION_LINE_HEIGHT, TOP_BAR_HEIGHT } from '../../lib/immersive-layout';

// ─── "Select camera" ────────────────────────────────────────────────────────
//
// A round glass button in the document camera's top row on a phone (at the
// start of the bottom row, level with the shutter, on a desktop) that opens a
// sheet listing every camera by its name (a
// laptop's own camera, a second webcam, a phone used as a webcam). The camera
// in use is ticked and says so in words. Shown only when there are two or
// more cameras to choose between. Mirrors the React Native SDK's
// components/viewfinder/CameraChooser.tsx and Flutter's
// widgets/camera_chooser.dart.

/** The smallest target a finger can hit reliably. */
const MIN_TARGET = 44;

export interface CameraChoice {
  cameras: CameraOption[];
  currentId: string | null;
  onChoose: (deviceId: string) => void;
}

/** The button and its sheet. Nothing when there is only one camera. */
export function CameraChooser({
  choice,
  size = TOP_BAR_HEIGHT,
  caption,
  className,
  style,
}: {
  choice: CameraChoice | null | undefined;
  /** The inline camera's top row height (inline-layout.ts); the top bar's otherwise. */
  size?: number;
  /** A word under the button, as the bottom row's side buttons carry
   *  (the desktop camera's bottom row, ImmersiveBottomBar SideButton). */
  caption?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const t = useText();
  const [open, setOpen] = useState(false);
  if (!choice || !offersCameraChoice(choice.cameras)) return null;

  // A compact control keeps the 44 target: its hit area reaches past its glass.
  const reach = Math.max(0, (MIN_TARGET - size) / 2);
  const button = (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label={t('general.camera.switch')}
      aria-haspopup="dialog"
      className={cn(
        'pointer-events-auto relative flex shrink-0 items-center justify-center rounded-full transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70',
        GLASS_CLASSES,
        caption ? undefined : className,
      )}
      style={{ width: size, height: size, ...(caption ? null : style) }}
    >
      {reach > 0 ? <span aria-hidden className="absolute" style={{ inset: -reach }} /> : null}
      <SwitchCamera size={Math.round((size * 20) / TOP_BAR_HEIGHT)} aria-hidden />
    </button>
  );
  return (
    <>
      {caption ? (
        // The caption hangs under the button, as a side button's does.
        <div className={cn('relative', className)} style={{ width: size, height: size, ...style }}>
          {button}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute whitespace-nowrap text-center text-[12px] font-medium"
            style={{
              top: size + CAPTION_GAP,
              left: -size,
              right: -size,
              lineHeight: `${CAPTION_LINE_HEIGHT}px`,
              color: IMMERSIVE_GLASS.caption,
            }}
          >
            {caption}
          </span>
        </div>
      ) : (
        button
      )}
      <CameraSheet open={open} choice={choice} onClose={() => setOpen(false)} />
    </>
  );
}

/**
 * The cameras in one soft grouped card: the house bottom sheet on a phone; on
 * a desktop a bottom sheet of the SDK window itself, rising from the window's
 * bottom and no wider than it, not a dialog over the whole screen (user,
 * 2026-12-11; WindowDialog, ui/drawer.tsx). It drags down to close.
 */
function CameraSheet({ open, choice, onClose }: { open: boolean; choice: CameraChoice; onClose: () => void }) {
  const t = useText();
  const desktop = useDesktopPointer();
  const title = t('general.camera.select');
  const list = (
    <SheetCard role="radiogroup" label={title}>
      {choice.cameras.map((camera) => {
        const inUse = camera.deviceId === choice.currentId;
        return (
          <SheetRow
            key={camera.deviceId}
            icon={Camera}
            title={camera.label}
            caption={inUse ? t('general.camera.inUse') : undefined}
            role="radio"
            selected={inUse}
            trailing={inUse ? <Check className="h-5 w-5 shrink-0 text-primary" aria-hidden /> : null}
            onClick={() => {
              onClose();
              choice.onChoose(camera.deviceId);
            }}
          />
        );
      })}
    </SheetCard>
  );

  if (desktop) {
    return (
      <WindowDialog open={open} onOpenChange={(next) => !next && onClose()}>
        <CameraSheetHeader title={title} onClose={onClose} />
        {list}
      </WindowDialog>
    );
  }

  return (
    <Drawer open={open} direction="bottom" shouldScaleBackground={false} onOpenChange={(next) => !next && onClose()}>
      <DrawerContent direction="bottom" className="max-h-[85%] sm:mx-auto sm:max-w-md">
        <div data-sheet-body="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6 pt-1">
          <CameraSheetHeader title={title} onClose={onClose} />
          {list}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/**
 * The camera list's opening, as the other sheets open (the sample documents'):
 * the switch glyph in its two soft rings with the close button beside it, then
 * the title (user, 2026-12-11).
 */
function CameraSheetHeader({ title, onClose }: { title: string; onClose: () => void }) {
  const t = useText();
  return (
    <div className="mb-5">
      <div className="flex items-start justify-between gap-4">
        <SheetHero icon={SwitchCamera} />
        <SheetCloseButton onClick={onClose} />
      </div>
      <DialogPrimitive.Title className="mt-4 font-heading text-2xl font-semibold text-foreground">{title}</DialogPrimitive.Title>
      <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
    </div>
  );
}
