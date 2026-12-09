'use client';

import React, { useRef } from 'react';
import { CircleCheck, Loader2, Upload, X } from '../components/icons';
import { UploadedFileThumb, UploadedImageTile, isImageFile } from '../components/UploadedFilePreview';
import { useText } from '../i18n';

export const BUSINESS_DOC_ACCEPTED_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

interface BusinessDocumentSlotProps {
  label: string;
  /**
   * Guidance the organisation wrote: which document, and what it has to show.
   * Optional because the business-documents step names a fixed catalogue the
   * applicant already recognises; a supporting document is whatever the org
   * called it, so this is often the only thing that makes it findable.
   */
  description?: string | null;
  required: boolean;
  /** Uploaded file name, when this slot already has a mediaId. */
  fileName: string | null;
  /** The in-memory File for tap-to-preview (null after a remount lost it). */
  file: File | null;
  uploading: boolean;
  error: string | null;
  onPick: (file: File) => void;
  onRemove: () => void;
}

/**
 * One upload slot on the business-documents step: a picker (photo or PDF) that
 * uploads immediately, then an uploaded row with replace/remove.
 *
 * Drawn as the chip intro is (2026-12-02, as the mobile SDKs): the soft
 * surface with no dashed outline, the upload glyph in a round tinted tile.
 */
export function BusinessDocumentSlot({
  label,
  description,
  required,
  fileName,
  file,
  uploading,
  error,
  onPick,
  onRemove,
}: BusinessDocumentSlotProps) {
  const t = useText();
  const inputRef = useRef<HTMLInputElement>(null);
  const uploaded = fileName !== null;

  return (
    <div className="space-y-1.5">
      <input
        ref={inputRef}
        type="file"
        accept={BUSINESS_DOC_ACCEPTED_MIMES.join(',')}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPick(file);
          e.target.value = '';
        }}
      />

      {uploaded ? (
        <div className="space-y-3 rounded-2xl bg-surface-soft p-4">
          {/* A picture is shown as the review's document card, which opens the viewer. */}
          <UploadedImageTile file={file} label={label} />
          <div className="flex items-center gap-3">
            {file && !isImageFile(file) ? (
              <UploadedFileThumb file={file} label={label} />
            ) : (
              <CircleCheck className="h-5 w-5 shrink-0 text-[var(--verification-success,#0DA211)]" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{fileName}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </div>
            <button
              type="button"
              className="text-xs font-medium text-primary hover:underline"
              onClick={() => inputRef.current?.click()}
            >
              {t('business.documents.replace')}
            </button>
            <button
              type="button"
              aria-label={t('business.documents.removeDocument', { document: label })}
              onClick={onRemove}
              className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="flex w-full items-center gap-4 rounded-2xl bg-surface-soft p-4 text-start transition-colors hover:bg-primary/[0.08] disabled:opacity-70"
        >
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/[0.14] text-primary">
            {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-semibold">
              {label}
              {required && <span className="text-destructive"> *</span>}
            </span>
            {description && !uploading && (
              <span className="mt-0.5 block text-xs leading-relaxed text-foreground/70">{description}</span>
            )}
            <span className="mt-0.5 block text-sm text-muted-foreground">
              {uploading ? t('business.documents.uploading') : t('business.documents.uploadHint')}
            </span>
          </span>
        </button>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
