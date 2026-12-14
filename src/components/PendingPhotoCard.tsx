'use client';

import React from 'react';
import { Camera, CircleX, Loader2, RotateCcw } from './icons';
import { UPLOADED_CARD } from './UploadedDocumentCard';
import { UploadedDocumentPage } from './UploadedDocumentPage';
import { cn } from '../lib/utils';
import { useText } from '../i18n';
import { PHOTO_SAVE_COPY, type PendingPhoto } from '../lib/photo-save';

// ─── A photo just taken with the SDK's camera, shown while it is saved ──────
//
// The camera closes the moment the photo exists, and this card shows it at
// once (lib/photo-save.ts): the page is the photo itself, without the
// uploaded tick until the save lands. While saving it says so, and that the
// document can be put down; a failed save keeps the photo here with Retake
// (the camera) and Try again (the same photo). The reason is the step's own
// upload error, shown where the step shows it. It wears the uploaded card's
// surface (components/UploadedDocumentCard), which it becomes.
// Mirrors the React Native SDK's components/PendingPhotoCard.tsx.

export function PendingPhotoCard({
  pending,
  label,
  onRetry,
  onRetake,
  className,
  ringClassName,
}: {
  pending: PendingPhoto;
  /** What the document is: the viewer's title and the spoken label. */
  label: string;
  onRetry: () => void;
  onRetake: () => void;
  /** The card's surface, where it sits on the soft surface already. */
  className?: string;
  ringClassName?: string;
}) {
  const t = useText();
  const saving = pending.status === 'saving';
  return (
    <div data-pending-photo={pending.status} className={cn(UPLOADED_CARD, className)}>
      <div className="flex items-center gap-5 px-4 py-5">
        <UploadedDocumentPage file={pending.file} label={label} ringClassName={ringClassName} ticked={false} />
        <div role="status" aria-live="polite" className="min-w-0 flex-1">
          {saving ? (
            <>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden />
                {t(PHOTO_SAVE_COPY.saving)}
              </p>
              <p className="mt-1.5 text-sm text-muted-foreground">{t(PHOTO_SAVE_COPY.taken)}</p>
            </>
          ) : (
            <p className="flex items-center gap-1.5 text-base font-semibold text-foreground">
              <CircleX className="h-4 w-4 shrink-0 text-destructive" aria-hidden />
              <span className="line-clamp-2 break-words">{label}</span>
            </p>
          )}
        </div>
      </div>
      {saving ? null : (
        <div className="flex divide-x divide-border border-t border-border">
          <button
            type="button"
            onClick={onRetake}
            className="flex min-h-[52px] flex-1 items-center justify-center gap-2 text-base font-semibold text-primary transition-colors duration-150 hover:bg-primary/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none"
          >
            <Camera className="h-4 w-4" aria-hidden />
            {t(PHOTO_SAVE_COPY.retake)}
          </button>
          <button
            type="button"
            onClick={onRetry}
            className="flex min-h-[52px] flex-1 items-center justify-center gap-2 text-base font-semibold text-primary transition-colors duration-150 hover:bg-primary/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none"
          >
            <RotateCcw className="h-4 w-4" aria-hidden />
            {t(PHOTO_SAVE_COPY.retry)}
          </button>
        </div>
      )}
    </div>
  );
}

/** What the step's Continue says while a photo is saved: a spinner and "Saving…". */
export function SavingLabel() {
  const t = useText();
  return (
    <span data-photo-saving className="inline-flex items-center gap-2">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      {t(PHOTO_SAVE_COPY.saving)}
    </span>
  );
}
