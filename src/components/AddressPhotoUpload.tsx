'use client';

import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Camera, CircleCheck, Loader2, RefreshCcw, X } from './icons';
import { DocumentTile } from './DocumentTile';
import { DocumentViewer } from './DocumentViewer';
import { useText } from '../i18n';
import { OptionalTag } from './ui/field';
import type { UploadCapture } from '../services/api';

// The entrance-photo capture as the HERO of its screen (redesign 2026-08-29):
// a tall dropzone while empty — the screen is about one decision, so the zone
// owns it — and once picked, the photo as the document review's card
// (components/DocumentTile, 2026-12-09) that opens the viewer, with Replace
// and Remove under it. The preview object URL lives here so the person can SEE
// what they attached — the only way to catch a wrong pick from the camera
// roll before submitting.

const PHOTO_MIMES = ['image/jpeg', 'image/png', 'image/webp'];

export function isAcceptedAddressPhoto(file: File): boolean {
  return PHOTO_MIMES.includes((file.type.split(';')[0] || '').toLowerCase());
}

/** What the step's photo camera reaches in here: the file chooser, and a photo it took. */
export interface AddressPhotoControls {
  chooseFile: () => void;
  pick: (file: File, capture: UploadCapture) => void;
}

interface AddressPhotoUploadProps {
  required: boolean;
  uploaded: boolean;
  uploading: boolean;
  /** [capture]: the SDK's camera took it, or the person picked the file. */
  onPick: (file: File, capture: UploadCapture) => void;
  onRemove: () => void;
  /** Opens the SDK's own camera (components/PhotoCamera), which the step renders. */
  onTakePhoto: () => void;
  controlRef?: React.Ref<AddressPhotoControls>;
}

export function AddressPhotoUpload({
  required,
  uploaded,
  uploading,
  onPick,
  onRemove,
  onTakePhoto,
  controlRef,
}: AddressPhotoUploadProps) {
  const t = useText();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (file: File, capture: UploadCapture) => {
    if (isAcceptedAddressPhoto(file)) {
      setPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
    }
    onPick(file, capture);
  };

  useImperativeHandle(controlRef, () => ({ chooseFile: () => inputRef.current?.click(), pick }));

  const remove = () => {
    setPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    onRemove();
  };
  const actionButton =
    'flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  const overlayPill =
    'inline-flex items-center gap-1.5 rounded-full bg-background/90 px-3 py-1.5 text-xs font-medium shadow backdrop-blur-sm transition-colors hover:bg-background';

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={PHOTO_MIMES.join(',')}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) pick(file, 'upload');
          e.target.value = '';
        }}
      />

      {uploaded && !uploading ? (
        preview ? (
          // The photo as the review's card (2026-12-09): its name above it, the
          // picture at its own shape, tap to open the viewer; the two actions
          // under it, as Retake sits under a document's side.
          <div className="space-y-2">
            <DocumentTile
              src={preview}
              label={t('address.photo.badge')}
              corners="soft"
              maxHeight={340}
              viewLabel={t('uploadDocument.viewer.viewNamed', { document: t('address.photo.badge') })}
              alt={t('address.photo.badge')}
              onOpen={() => setViewing(0)}
              captionEnd={<CircleCheck className="h-3.5 w-3.5 shrink-0 text-[var(--verification-success,#0DA211)]" aria-hidden />}
            />
            <div className="flex gap-2">
              <button type="button" onClick={onTakePhoto} className={actionButton}>
                <RefreshCcw className="h-4 w-4" /> {t('address.photo.replace')}
              </button>
              <button type="button" onClick={remove} className={actionButton} aria-label={t('address.photo.removeLabel')}>
                <X className="h-4 w-4" /> {t('address.photo.remove')}
              </button>
            </div>
            <DocumentViewer
              pages={[{ key: preview, label: t('address.photo.badge'), src: preview, alt: t('uploadDocument.viewer.photoNamed', { document: t('address.photo.badge') }) }]}
              index={viewing}
              onIndexChange={setViewing}
              onClose={() => setViewing(null)}
            />
          </div>
        ) : (
          // A restored session holds the uploaded mediaId but not the bytes.
          <div className="relative overflow-hidden rounded-2xl border border-border">
            <div className="flex h-[300px] w-full flex-col items-center justify-center gap-2 bg-muted/30 sm:h-[340px]">
              <CircleCheck className="h-8 w-8 text-[var(--verification-success,#0DA211)]" />
              <p className="text-sm font-semibold">{t('address.photo.added')}</p>
            </div>
            <div className="absolute bottom-3 end-3 flex gap-2">
              <button type="button" onClick={onTakePhoto} className={overlayPill}>
                <RefreshCcw className="h-3.5 w-3.5" /> {t('address.photo.replace')}
              </button>
              <button type="button" onClick={remove} className={overlayPill} aria-label={t('address.photo.removeLabel')}>
                <X className="h-3.5 w-3.5" /> {t('address.photo.remove')}
              </button>
            </div>
          </div>
        )
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={onTakePhoto}
          className="group flex min-h-[300px] w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-border px-6 py-8 text-center transition-colors hover:border-primary/60 hover:bg-primary/5 disabled:opacity-70 sm:min-h-[340px]"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20 transition-transform group-hover:scale-105">
            {uploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <Camera className="h-6 w-6" />}
          </span>
          <span className="space-y-1">
            {/* An optional photo carries the "Optional" tag, as every optional
                field does (user decision 2026-12-11), not a trailing word. */}
            <span className="flex flex-wrap items-center justify-center text-base font-semibold">
              {uploading ? t('address.photo.uploading') : t('address.photo.cta')}
              {!uploading && !required ? <OptionalTag>{t('business.optional')}</OptionalTag> : null}
            </span>
            {!uploading && (
              <span className="block text-sm text-muted-foreground">{t('address.photo.hint')}</span>
            )}
          </span>
          {!uploading && (
            <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
              {t('address.photo.formats')}
            </span>
          )}
        </button>
      )}
    </>
  );
}
