'use client';

import React, { useEffect, useState } from 'react';
import { X } from './icons';
import { useText } from '../i18n';

// What an uploaded file's preview is built from (business documents, proof of
// address, supporting documents): its object URL, whether it is a PDF, and the
// full-screen file view a PDF opens. The preview itself is the small ticked page
// (components/UploadedDocumentPage), whose photo opens the document viewer.
// Preview works off the in-memory File via an object URL (no server round-trip;
// after a remount that loses the File, the page stands in without it).

/** Object URL for a File, revoked automatically on change/unmount. Created
 *  INSIDE the effect (not useMemo) so StrictMode's mount→cleanup→remount cycle
 *  re-creates a fresh URL instead of leaving a revoked one in `src`. */
export function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

export function isPdf(file: File): boolean {
  return (file.type.split(';')[0] || '').toLowerCase() === 'application/pdf';
}

export function FileViewerOverlay({
  url,
  pdf,
  label,
  onClose,
}: {
  url: string;
  pdf: boolean;
  label: string;
  onClose: () => void;
}) {
  const t = useText();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-black/90 animate-fade-in"
      role="dialog"
      aria-label={t('general.filePreview.dialog', { document: label })}
      onClick={onClose}
    >
      <div className="flex items-center justify-between gap-3 p-4">
        <p className="truncate text-sm font-medium text-white/90">{label}</p>
        <button
          type="button"
          aria-label={t('general.filePreview.close')}
          onClick={onClose}
          className="rounded-full bg-white/10 p-2 text-white transition-colors hover:bg-white/20"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 p-4 pt-0" onClick={(e) => e.stopPropagation()}>
        {pdf ? (
          <iframe src={url} title={label} className="h-full w-full rounded-lg bg-white" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={label} className="mx-auto h-full w-auto max-w-full rounded-lg object-contain" />
        )}
      </div>
    </div>
  );
}
