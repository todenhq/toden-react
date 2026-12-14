'use client';

import React, { useRef } from 'react';
import { UploadedDocumentCard } from '../../components/UploadedDocumentCard';
import { PendingPhotoCard } from '../../components/PendingPhotoCard';
import type { PendingPhoto } from '../../lib/photo-save';
import { useText } from '../../i18n';
import { displayFileName } from '../../lib/display-file-name';
import { BUSINESS_DOC_ACCEPTED_MIMES } from '../BusinessDocumentSlot';
import { PoaUploadActions } from '../PoaUploadActions';
import { documentTileCapture } from '../supporting-document-tiles';

const sizeLabel = (bytes: number | undefined) =>
  bytes == null ? null : bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;


/**
 * The one upload a group needs: proof of address's two tiles, "Take a photo"
 * (the SDK's camera) and "Upload a file" (the picker, or a file dropped on
 * it; 2026-12-12), as proof of address and the supporting documents have
 * them, then the file it holds with Replace and Remove.
 */
export function DocumentDropZone({
  title,
  fileName,
  size,
  file,
  mediaId,
  uploading,
  error,
  onPick,
  onTakePhoto,
  onRemove,
  pendingPhoto = null,
  onRetryPhoto,
  onRetakePhoto,
}: {
  /** The group, for labels read out with the controls. */
  title: string;
  fileName: string | null;
  size?: number;
  file: File | null;
  /** The upload's id: a restored one with no File is fetched back to be shown. */
  mediaId?: string | null;
  uploading: boolean;
  error: string | null;
  onPick: (file: File) => void;
  /** "Take a photo": the SDK's own camera (BusinessDocumentsStep draws it). */
  onTakePhoto: () => void;
  onRemove: () => void;
  /** A camera photo of this group, shown while it saves or after its save failed. */
  pendingPhoto?: PendingPhoto | null;
  /** Try again: the same photo. */
  onRetryPhoto?: () => void;
  /** Retake: the camera again. */
  onRetakePhoto?: () => void;
}) {
  const t = useText();
  const fileRef = useRef<HTMLInputElement>(null);
  const accept = BUSINESS_DOC_ACCEPTED_MIMES.join(',');
  const take = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (picked) onPick(picked);
    e.target.value = '';
  };

  const inputs = (
    <>
      <input ref={fileRef} type="file" accept={accept} className="hidden" onChange={take} />
    </>
  );

  // A camera photo, shown the moment the camera closes while it saves.
  if (pendingPhoto) {
    return (
      <div className="space-y-2">
        {inputs}
        <PendingPhotoCard
          pending={pendingPhoto}
          label={title}
          onRetry={() => onRetryPhoto?.()}
          onRetake={onRetakePhoto ?? onTakePhoto}
        />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
    );
  }

  if (fileName !== null) {
    const kb = sizeLabel(size);
    return (
      <div className="space-y-2">
        {inputs}
        {/* Proof of address's own uploaded card (components/
            UploadedDocumentCard; user, 2026-12-12): the ticked page, the
            file's name, the group and the size under it, Replace and Remove
            as its foot. Replace opens the picker. */}
        <UploadedDocumentCard
          file={file}
          mediaId={mediaId}
          fileName={displayFileName(fileName) ?? title}
          label={title}
          // The group is the panel's own heading: the line under the name says the size.
          detail={kb ? <span className="truncate">{kb}</span> : undefined}
          replaceLabel={t('business.documents.replaceNamed', { document: title })}
          removeLabel={t('business.documents.removeNamed', { document: title })}
          onReplace={() => fileRef.current?.click()}
          onRemove={onRemove}
        />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
    );
  }

  // Two ways in, side by side, as proof of address and the supporting
  // documents have them (user, 2026-12-12): the SDK's own camera, and the
  // file picker, which also takes a dropped file. The company documents ask
  // with no capture setting, so both show (documentTileCapture).
  return (
    <div className="space-y-2">
      {inputs}
      <PoaUploadActions
        capture={documentTileCapture(undefined)}
        uploading={uploading}
        uploadingLabel={t('business.documents.uploading')}
        onCamera={onTakePhoto}
        onFile={() => fileRef.current?.click()}
        onDropFile={onPick}
      />
      {/* What the upload takes, under both. */}
      {!uploading && <p className="px-1 text-xs text-muted-foreground">{t('business.documents.uploadHint')}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
