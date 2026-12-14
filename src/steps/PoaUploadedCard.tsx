'use client';

import React from 'react';
import { UploadedDocumentCard } from '../components/UploadedDocumentCard';
import { PoaFlag } from './ProofOfAddressParts';

// Proof of Address after the upload: the shared uploaded card
// (components/UploadedDocumentCard, which the supporting and company
// documents use too), with where the document is from and what kind it is
// under its name.

/** The card after a file: the document, what it is, and a way to change it. */
export function PoaUploadedCard({
  pickedFile,
  mediaId,
  fileName,
  typeLabel,
  country,
  onReplace,
  onRemove,
}: {
  pickedFile: File | null;
  /** The upload's id: a restored one with no File is fetched back to be shown. */
  mediaId?: string | null;
  fileName: string | null;
  typeLabel: string;
  country: string | null;
  onReplace: () => void;
  onRemove: () => void;
}) {
  return (
    <UploadedDocumentCard
      file={pickedFile}
      mediaId={mediaId}
      fileName={fileName}
      label={typeLabel}
      detail={
        <>
          <PoaFlag country={country} className="h-4 w-4 shrink-0" />
          <span className="truncate">{typeLabel}</span>
        </>
      }
      onReplace={onReplace}
      onRemove={onRemove}
    />
  );
}
