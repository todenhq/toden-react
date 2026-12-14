'use client';

import React, { useRef } from 'react';
import { Loader2, Upload, X } from '../components/icons';
import { UploadedDocumentPage } from '../components/UploadedDocumentPage';
import { useText } from '../i18n';
import { OptionalTag } from '../components/ui/field';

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
        <div className="rounded-2xl bg-surface-soft p-4">
          {/* The document, photo or PDF, is proof of address's small ticked
              page beside its name, opening the viewer, as React Native and
              Flutter show it (components/UploadedDocumentPage, user
              2026-12-11); Replace and Remove sit under the name. */}
          <div className="flex items-start gap-4">
            <UploadedDocumentPage file={file} label={label} />
            <div className="flex min-w-0 flex-1 flex-col self-stretch">
              <p className="line-clamp-2 break-all text-sm font-medium">{fileName}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
              <div className="-ms-2 mt-auto flex items-center pt-2">
                <button
                  type="button"
                  className="flex min-h-11 items-center rounded-lg px-2 text-xs font-medium text-primary hover:underline"
                  onClick={() => inputRef.current?.click()}
                >
                  {t('business.documents.replace')}
                </button>
                <button
                  type="button"
                  aria-label={t('business.documents.removeDocument', { document: label })}
                  onClick={onRemove}
                  className="ms-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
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
            {/* A required slot is plain, an optional one carries the
                "Optional" tag; never an asterisk (user decision 2026-12-11). */}
            <span className="flex min-w-0 items-center text-base font-semibold">
              <span className="truncate">{label}</span>
              {required ? null : <OptionalTag>{t('business.optional')}</OptionalTag>}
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
