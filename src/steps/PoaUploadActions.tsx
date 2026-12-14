'use client';

import React, { useEffect, useState } from 'react';
import { Camera, Loader2, Upload } from '../components/icons';
import { useText } from '../i18n';
import { cn } from '../lib/utils';

/** A phone or tablet, where a dropped file is not a thing. */
function useTouchDevice(): boolean {
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    setTouch(typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches));
  }, []);
  return touch;
}

// One way in, as a tile (2026-12-02, as the mobile SDKs): the camera in the
// brand's colour, the file on the soft surface of the chip intro's cards,
// each with its glyph in a round tile and a title over a hint.
const TILE =
  'flex min-h-[132px] flex-1 flex-col items-start justify-between gap-4 rounded-2xl p-4 text-start transition-[background-color,box-shadow,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

/**
 * How the document comes in, as the workflow's `proofOfAddress.capture` says:
 * take a photo, upload a file, or both side by side (the default). The photo
 * opens the SDK's own camera (components/PhotoCamera), on a desktop as well.
 * The file tile also takes a dropped file. While the upload runs the tiles
 * give way to one progress row.
 */
export function PoaUploadActions({
  capture = 'both',
  uploading,
  onCamera,
  onFile,
  onDropFile,
  uploadingLabel,
}: {
  capture?: 'both' | 'camera' | 'file';
  uploading: boolean;
  /** The progress row's words; proof of address's own by default. */
  uploadingLabel?: string;
  onCamera: () => void;
  onFile: () => void;
  onDropFile: (file: File) => void;
}) {
  const t = useText();
  const touch = useTouchDevice();
  const [dragging, setDragging] = useState(false);

  if (uploading) {
    return (
      <div role="status" className="flex items-center gap-4 rounded-2xl bg-surface-soft p-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/[0.14] text-primary">
          <Loader2 className="h-4 w-4 animate-spin" />
        </span>
        <span className="text-sm font-medium">{uploadingLabel ?? t('proofOfAddress.uploading')}</span>
      </div>
    );
  }

  // Two tiles side by side (2026-12-02): taking a photo is the way most
  // people will go, so it is the filled one.
  return (
    <div className="flex gap-3">
      {capture !== 'file' && (
        <button type="button" onClick={onCamera} className={cn(TILE, 'bg-primary text-primary-foreground hover:opacity-95')}>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.22]">
            <Camera className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-base font-semibold">{t('proofOfAddress.action.camera')}</span>
            <span className="mt-0.5 block text-sm opacity-80">{t('proofOfAddress.action.cameraHint')}</span>
          </span>
        </button>
      )}
      {capture !== 'camera' && (
        <button
          type="button"
          onClick={onFile}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const file = event.dataTransfer.files?.[0];
            if (file) onDropFile(file);
          }}
          className={cn(
            TILE,
            capture === 'file' && 'min-h-0 flex-row items-center justify-start',
            // A dragged file over the tile: the tint and a ring, in place of
            // the old border, which the soft surface no longer has.
            dragging ? 'bg-primary/10 ring-2 ring-primary' : 'bg-surface-soft hover:bg-primary/[0.08]',
          )}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/[0.14] text-primary">
            <Upload className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-base font-semibold text-foreground">
              {dragging ? t('proofOfAddress.drop') : t('proofOfAddress.action.file')}
            </span>
            <span className="mt-0.5 block text-sm text-muted-foreground">
              {t(touch ? 'proofOfAddress.action.fileHint' : 'proofOfAddress.action.fileOrDropHint')}
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
