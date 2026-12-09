'use client';

import React, { useEffect, useState } from 'react';
import { FileText, X } from './icons';
import { DocumentTile } from './DocumentTile';
import { DocumentViewer } from './DocumentViewer';
import { useText } from '../i18n';

// Preview affordance for user-uploaded files (business documents, proof of
// address, supporting documents). A picture is shown as the review's document
// card (UploadedImageTile: DocumentTile + DocumentViewer, 2026-12-09); a PDF
// keeps its thumbnail in the uploaded row, which opens the PDF full screen. Preview works off the in-memory File
// via an object URL (no server round-trip; after a remount that loses the
// File, callers fall back to their plain uploaded row).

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

/** A picture the browser can draw: shown as a card rather than a file row's thumbnail. */
export function isImageFile(file: File | null): file is File {
  return !!file && (file.type.split(';')[0] || '').toLowerCase().startsWith('image/');
}

/**
 * An uploaded picture as the document card, at the picture's own shape, that
 * opens the viewer. Nothing for a PDF or a file lost to a remount: the caller
 * keeps its row's thumbnail or stand-in for those.
 */
export function UploadedImageTile({
  file,
  label,
  maxHeight = 280,
  className,
}: {
  file: File | null;
  /** The document's name: the caption above the card and the viewer's title. */
  label: string;
  /** The tallest the card is drawn. */
  maxHeight?: number;
  className?: string;
}) {
  const image = isImageFile(file) ? file : null;
  const url = useObjectUrl(image);
  const t = useText();
  const [viewing, setViewing] = useState<number | null>(null);
  if (!url) return null;
  return (
    <div className={className}>
      <DocumentTile
        src={url}
        label={label}
        corners="soft"
        maxHeight={maxHeight}
        viewLabel={t('uploadDocument.viewer.viewNamed', { document: label })}
        alt={t('general.filePreview.thumbnail', { document: label })}
        onOpen={() => setViewing(0)}
      />
      <DocumentViewer
        pages={[{ key: url, label, src: url, alt: t('uploadDocument.viewer.photoNamed', { document: label }) }]}
        index={viewing}
        onIndexChange={setViewing}
        onClose={() => setViewing(null)}
      />
    </div>
  );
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

/**
 * 48px tap-to-preview thumbnail for an uploaded file. Images render a real
 * thumbnail; PDFs a document tile. Null `file` renders nothing (caller shows
 * its non-preview fallback).
 */
export function UploadedFileThumb({ file, label }: { file: File | null; label: string }) {
  const url = useObjectUrl(file);
  const t = useText();
  const [open, setOpen] = useState(false);
  if (!file || !url) return null;
  const pdf = isPdf(file);

  return (
    <>
      <button
        type="button"
        aria-label={t('general.filePreview.open', { document: label })}
        onClick={() => setOpen(true)}
        className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-primary"
      >
        {pdf ? (
          <span className="flex h-full w-full items-center justify-center bg-muted">
            <FileText className="h-5 w-5 text-muted-foreground" />
          </span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={t('general.filePreview.thumbnail', { document: label })} className="h-full w-full object-cover" />
        )}
      </button>
      {open && <FileViewerOverlay url={url} pdf={pdf} label={label} onClose={() => setOpen(false)} />}
    </>
  );
}
