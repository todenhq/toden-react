'use client';

import React, { useRef, useState } from 'react';
import { BadgeCheck, Check, FileText, PenLine, X } from '../components/icons';
import { SheetTile, TileBadge } from '../components/SheetParts';
import { RestoredSignaturePreview, SignaturePreview } from '../components/SignaturePreview';
import { UploadedDocumentCard } from '../components/UploadedDocumentCard';
import { PendingPhotoCard } from '../components/PendingPhotoCard';
import type { PendingPhoto } from '../lib/photo-save';
import { useText } from '../i18n';
import { OptionalTag } from '../components/ui/field';
import { BUSINESS_DOC_ACCEPTED_MIMES } from './BusinessDocumentSlot';
import { SupportingDocumentSignature } from './SupportingDocumentSignature';
import { PoaUploadActions } from './PoaUploadActions';
import { supportingTileCapture } from './supporting-document-tiles';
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
  /** The upload's id: a restored one (no File, no strokes) is fetched back to be shown. */
  mediaId?: string | null;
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
  /** "Use a sample document", in Sandbox (components/SampleDocumentAction). */
  sampleAction?: React.ReactNode;
  /** A camera photo of this document, shown while it saves or after its save failed. */
  pendingPhoto?: PendingPhoto | null;
  /** Try again: the same photo. */
  onRetryPhoto?: () => void;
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
  mediaId,
  uploading,
  error,
  onPick,
  onRemove,
  capture,
  drawn,
  onSign,
  onTakePhoto,
  sampleAction,
  pendingPhoto = null,
  onRetryPhoto,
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
  // The pen mark, where no signature can be drawn.
  const penMark = (
    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/[0.14] text-primary">
      <PenLine className="h-4 w-4" />
    </span>
  );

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
          {/* One convention on every input (user decision 2026-12-11): a
              required document is unmarked, an optional one carries the
              "Optional" tag. */}
          {required ? null : (
            <span className="shrink-0">
              <OptionalTag>{t('supportingDocuments.card.optional')}</OptionalTag>
            </span>
          )}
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
        {pendingPhoto ? (
          // A camera photo, shown the moment the camera closes while it
          // saves; Retake opens the camera again, Try again resends it.
          <PendingPhotoCard
            pending={pendingPhoto}
            label={label}
            onRetry={() => onRetryPhoto?.()}
            onRetake={onTakePhoto}
            className="bg-background"
            ringClassName="border-background"
          />
        ) : uploaded ? (
          <div className="space-y-3">
            {drawn ? (
              // Signed on screen: the signature (or its pen mark, once the
              // screen has been left) beside "Signature saved", as before.
              <div className="flex items-center gap-3 rounded-2xl bg-background p-3">
                {signed ? (
                  <SignaturePreview drawing={signed} label={t('supportingDocuments.signature.preview')} />
                ) : mediaId ? (
                  // Kept before this screen: its saved picture, fetched back.
                  <RestoredSignaturePreview mediaId={mediaId} label={t('supportingDocuments.signature.preview')} fallback={penMark} />
                ) : (
                  penMark
                )}
                <p className="min-w-0 flex-1 truncate text-sm font-medium">{t('supportingDocuments.signature.saved')}</p>
                <button
                  type="button"
                  className="flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
                  // Edit reopens the pad with the signature in it.
                  onClick={onRemove}
                >
                  <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('supportingDocuments.signature.redo')}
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
            ) : (
              // Proof of address's own uploaded card (components/
              // UploadedDocumentCard; user, 2026-12-12: "the preview should
              // look like the preview from POA"): the ticked page, the file's
              // name, the document under it, Replace and Remove as its foot.
              // Replace opens the picker (or the camera). On the card's soft
              // surface it takes the page colour.
              <UploadedDocumentCard
                file={file}
                mediaId={mediaId}
                fileName={fileName}
                label={label}
                detail={<span className="truncate">{label}</span>}
                removeLabel={t('supportingDocuments.card.removeLabel', { document: label })}
                onReplace={choose}
                onRemove={() => {
                  setSigned(null);
                  onRemove();
                }}
                className="bg-background"
                ringClassName="border-background"
              />
            )}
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
          // Two ways in, side by side, as proof of address has them (user,
          // 2026-12-12: "one side should say take a photo, the other one
          // should say upload"): the SDK's own camera, with its viewer and
          // cropper, and the file picker, which also takes a dropped file. A
          // camera-only document shows the camera alone, a file-only one the
          // upload alone, full width (supportingTileCapture).
          <div className="space-y-2">
            <PoaUploadActions
              capture={supportingTileCapture(capture)}
              uploading={uploading}
              uploadingLabel={t('supportingDocuments.card.uploading')}
              onCamera={onTakePhoto}
              onFile={() => inputRef.current?.click()}
              onDropFile={onPick}
            />
            {/* What the upload takes, under both. */}
            {!uploading && capture !== 'camera' && (
              <p className="px-1 text-xs text-muted-foreground">{t('supportingDocuments.card.uploadHint')}</p>
            )}
          </div>
        )}

        {/* Sandbox only: a sample in place of a file (renders nothing elsewhere).
            Mounted while the card asks for a file, a signature included
            (drawn only, or drawn or uploaded, pad open or not): the sample
            signature fills it, and Core records it as the card takes it
            (user, 2026-12-12). The step pins it above "Protected by"
            (step-footer-slot.tsx). */}
        {!uploaded && !pendingPhoto && sampleAction}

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
