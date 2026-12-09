'use client';

import React, { useRef, useState } from 'react';
import { BadgeCheck, Camera, Check, FileText, Loader2, PenLine, Upload, X } from '../components/icons';
import { SheetTile, TileBadge } from '../components/SheetParts';
import { SignaturePreview } from '../components/SignaturePreview';
import { UploadedFileThumb, UploadedImageTile, isImageFile } from '../components/UploadedFilePreview';
import { useText } from '../i18n';
import { BUSINESS_DOC_ACCEPTED_MIMES } from './BusinessDocumentSlot';
import { SupportingDocumentSignature } from './SupportingDocumentSignature';
import type { SignatureDrawing } from '../lib/signature';

interface SupportingDocumentCardProps {
  /** 1-based, so the list reads as a checklist rather than a pile. */
  position: number;
  total: number;
  label: string;
  /** Guidance the organisation wrote: which document, and what it has to show. */
  description: string | null;
  required: boolean;
  /** The named values the server will read off it, in the author's words. */
  reads: string[];
  fileName: string | null;
  /** The in-memory File for a thumbnail (null after a remount lost it). */
  file: File | null;
  uploading: boolean;
  error: string | null;
  onPick: (file: File) => void;
  onRemove: () => void;
  /** How it is provided: a file or photo (upload), one already on the device
   *  (file: on the web the same picker, as a page cannot take the camera out
   *  of a phone's own chooser), a photo taken there and then (camera), a
   *  signature drawn on screen, or either of the last. */
  capture: 'upload' | 'draw' | 'draw_or_upload' | 'camera' | 'file';
  /** The provided document was signed on screen. */
  drawn: boolean;
  onSign: (drawing: SignatureDrawing) => void;
  /** A camera document: open the SDK's own camera (components/PhotoCamera). */
  onTakePhoto: () => void;
}

/**
 * One requested document: what it is, what it is being taken FOR, and the
 * upload that satisfies it.
 *
 * The middle part is the point. A supporting document is whatever the
 * organisation named it, so an upload slot with a title on it tells the
 * applicant almost nothing; naming the values that will be read off it says
 * what the document is actually for, and is the honest thing to show somebody
 * before they hand over a bank statement.
 */
export function SupportingDocumentCard({
  position,
  total,
  label,
  description,
  required,
  reads,
  fileName,
  file,
  uploading,
  error,
  onPick,
  onRemove,
  capture,
  drawn,
  onSign,
  onTakePhoto,
}: SupportingDocumentCardProps) {
  const t = useText();
  const inputRef = useRef<HTMLInputElement>(null);
  const uploaded = fileName !== null;
  const errorId = `supporting-doc-error-${position}`;
  // Where the workflow offers both, the pad comes first: it is the shorter way.
  const [uploadInstead, setUploadInstead] = useState(false);
  const signing = (capture === 'draw' || capture === 'draw_or_upload') && !uploadInstead;
  // Camera: the SDK's own camera rather than the file chooser, on a desktop
  // as on a phone. The step renders it; this card only asks for it.
  const camera = capture === 'camera';
  const choose = () => (camera ? onTakePhoto() : inputRef.current?.click());
  // What was signed, kept so it can be shown once saved and reopened by Edit.
  // It lives only as long as this screen: a resumed session shows the pen mark.
  const [signed, setSigned] = useState<SignatureDrawing | null>(null);

  return (
    <section
      aria-label={label}
      // The chip intro's soft card (2026-12-02, as the mobile SDKs): the soft
      // surface, no border, the wells inside it in the page colour. Its state
      // is the tile's (a green check), so the card itself stays one colour.
      className="overflow-hidden rounded-2xl bg-surface-soft transition-colors"
    >
      <input
        ref={inputRef}
        type="file"
        accept={BUSINESS_DOC_ACCEPTED_MIMES.join(',')}
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) onPick(picked);
          e.target.value = '';
        }}
      />

      <div className="space-y-3 p-4">
        <div className="flex items-start gap-4">
          {/* The chip intro's round tinted tile: a document glyph, its place
              on a small badge when there are several, and a green check once
              it is provided, so the state reads without the number. */}
          <SheetTile icon={uploaded ? BadgeCheck : FileText} tone={uploaded ? 'success' : 'primary'}>
            {!uploaded && total > 1 ? <TileBadge n={position} /> : null}
          </SheetTile>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-base font-semibold leading-snug text-foreground">{label}</p>
            {description && <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{description}</p>}
          </div>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
              required ? 'bg-destructive/10 text-destructive' : 'bg-background text-muted-foreground'
            }`}
          >
            {t(required ? 'supportingDocuments.card.required' : 'supportingDocuments.card.optional')}
          </span>
        </div>

        {reads.length > 0 && (
          <div className="rounded-2xl bg-background px-3 py-3">
            {/* Sentence case, as the chip intro's labels (2026-12-02). */}
            <p className="text-sm font-semibold text-muted-foreground">{t('supportingDocuments.card.reads')}</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {reads.map((read) => (
                <li
                  key={read}
                  className="flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-sm font-medium text-foreground"
                >
                  <Check className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
                  {read}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="border-t border-border p-3">
        {uploaded ? (
          <div className="space-y-3">
            {/* A picture is shown as the review's document card, which opens the viewer. */}
            {!drawn && <UploadedImageTile file={file} label={label} className="px-1 pt-1" />}
            {/* The page colour inside the card's soft surface, as the slot. */}
            <div className="flex items-center gap-3 rounded-2xl bg-background p-3">
              {drawn && signed ? (
                <SignaturePreview drawing={signed} label={t('supportingDocuments.signature.preview')} />
              ) : drawn ? (
                <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/[0.14] text-primary">
                  <PenLine className="h-4 w-4" />
                </span>
              ) : isImageFile(file) ? null : (
                <UploadedFileThumb file={file} label={label} />
              )}
              <p className="min-w-0 flex-1 truncate text-sm font-medium">
                {drawn ? t('supportingDocuments.signature.saved') : fileName}
              </p>
              <button
                type="button"
                className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
                // Edit reopens the pad with the signature in it; replacing a file opens the picker.
                onClick={() => (drawn ? onRemove() : choose())}
              >
                {drawn && <PenLine className="h-3.5 w-3.5" aria-hidden="true" />}
                {t(drawn ? 'supportingDocuments.signature.redo' : 'supportingDocuments.card.replace')}
              </button>
              <button
                type="button"
                aria-label={t('supportingDocuments.card.removeLabel', { document: label })}
                onClick={() => {
                  setSigned(null);
                  onRemove();
                }}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-soft hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : signing ? (
          <SupportingDocumentSignature
            label={label}
            saving={uploading}
            initial={signed}
            onSave={(drawing) => {
              setSigned(drawing);
              onSign(drawing);
            }}
            onUploadInstead={capture === 'draw_or_upload' ? () => setUploadInstead(true) : undefined}
          />
        ) : (
          <button
            type="button"
            disabled={uploading}
            onClick={choose}
            aria-describedby={error ? errorId : undefined}
            // No dashed outline (2026-12-02): the page colour inside the
            // card, the glyph in the chip intro's round tinted tile.
            className="flex min-h-11 w-full items-center gap-4 rounded-2xl bg-background p-4 text-start transition-colors hover:bg-primary/[0.05] active:bg-primary/[0.08] disabled:opacity-60"
          >
            <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/[0.14] text-primary">
              {uploading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : camera ? (
                <Camera className="h-5 w-5" />
              ) : (
                <Upload className="h-5 w-5" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold text-foreground">
                {uploading
                  ? t('supportingDocuments.card.uploading')
                  : t(camera ? 'supportingDocuments.card.capture' : 'supportingDocuments.card.upload', {
                      document: label.toLowerCase(),
                    })}
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {t(camera ? 'supportingDocuments.card.captureHint' : 'supportingDocuments.card.uploadHint')}
              </span>
            </span>
          </button>
        )}

        {!uploaded && capture === 'draw_or_upload' && uploadInstead && (
          <button
            type="button"
            disabled={uploading}
            onClick={() => setUploadInstead(false)}
            className="mt-1 min-h-11 w-full rounded-lg px-2 text-xs font-medium text-primary transition-colors hover:bg-primary/10 disabled:opacity-50"
          >
            {t('supportingDocuments.signature.drawInstead')}
          </button>
        )}

        {error && (
          <p id={errorId} role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
