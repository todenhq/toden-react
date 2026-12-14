'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, FileText } from './icons';
import { DocumentViewer } from './DocumentViewer';
import { FileViewerOverlay, isPdf, useObjectUrl } from './UploadedFilePreview';
import { cn } from '../lib/utils';
import { useText } from '../i18n';
import { useRestoredMedia, type RestoredMedia } from '../lib/restored-media';
import { parseCornerCap, uploadedPageRing } from '../lib/document-card';

// ─── An uploaded document as a small page beside its name ───────────────────
//
// What every uploaded document shows back (user, 2026-12-11: "let it look like
// the one from POA"): proof of address, supporting documents and company
// documents, the same page on React Native (components/UploadedDocumentPage)
// and Flutter (widgets/uploaded_document_page.dart). An 88 by 114 white page
// with a soft shadow, the green tick on its bottom-end corner. A photo stands
// straight and opens the document viewer (zoom, turn); a PDF keeps the file
// view, which shows its pages; a PDF, or a page whose File a remount lost,
// is the tilted page glyph.
//
// A restored upload (a resume, or a phone's hand-back: an id and no File) is
// fetched back from the server (lib/restored-media.ts) and then drawn exactly
// as a fresh one, viewer included; the page pulses while it comes, and stays
// the ticked page glyph when it cannot be had (user, 2026-12-12).

/** The page's size, the same in every SDK. */
export const UPLOADED_PAGE_WIDTH = 88;
export const UPLOADED_PAGE_HEIGHT = 114;

/**
 * PURE. What the page shows: the skeleton while a restored upload is on its
 * way (or here and not yet drawable), the ticked page when there is nothing to
 * draw (a lost File, a restored upload that cannot be had), else the file.
 */
export function uploadedPageView(fresh: File | null, restored: RestoredMedia, url: string | null): 'skeleton' | 'page' | 'file' {
  if (!fresh && (restored.status === 'loading' || (restored.status === 'ready' && !url))) return 'skeleton';
  const file = fresh ?? (restored.status === 'ready' ? restored.file : null);
  return file && url ? 'file' : 'page';
}

export function UploadedDocumentPage({
  file: freshFile,
  mediaId,
  label,
  ringClassName = 'border-surface-soft',
  ticked = true,
}: {
  /** The in-memory File (null after a remount lost it). */
  file: File | null;
  /** The upload's id, so a restored upload with no File can be fetched back. */
  mediaId?: string | null;
  /** What the document is: the viewer's title and the spoken label. */
  label: string;
  /** The tick's ring, in the colour the page sits on, so the tick reads cut out of it. */
  ringClassName?: string;
  /** False while the photo is still being saved (components/PendingPhotoCard): no tick yet. */
  ticked?: boolean;
}) {
  const restored = useRestoredMedia(mediaId, !freshFile);
  const file = freshFile ?? (restored.status === 'ready' ? restored.file : null);
  const url = useObjectUrl(file);
  const t = useText();
  const [open, setOpen] = useState(false);
  const view = uploadedPageView(freshFile, restored, url);
  // On its way: the page itself, pulsing, until the picture can be drawn.
  if (view === 'skeleton') return <UploadedPageSkeleton label={label} />;
  const pdf = file ? isPdf(file) : false;
  const page = cn(
    'relative h-[114px] w-[88px] shrink-0 rounded-lg bg-white shadow-md shadow-black/10',
    (pdf || !file || !url) && '-rotate-2',
  );
  const badge = ticked && (
    <span
      data-uploaded-page-tick
      className={cn(
        'absolute -bottom-2 -end-2 flex h-7 w-7 items-center justify-center rounded-full border-[3px] bg-[var(--verification-success,#0DA211)] text-white animate-checkmark-pop',
        ringClassName,
      )}
    >
      <Check className="h-3.5 w-3.5" />
    </span>
  );

  // After a remount the File is gone: the page stands in, still ticked.
  if (!file || !url) {
    return (
      <span data-uploaded-page className={cn(page, 'flex items-center justify-center')}>
        <FileText className="h-7 w-7 text-gray-400" />
        {badge}
      </span>
    );
  }
  return (
    <>
      {pdf ? (
        <button
          type="button"
          data-uploaded-page
          aria-label={t('general.filePreview.open', { document: label })}
          onClick={() => setOpen(true)}
          className={cn(
            page,
            'transition-transform duration-200 ease-out hover:rotate-0 hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none',
          )}
        >
          <span className="block h-full w-full overflow-hidden rounded-lg">
            <span className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gray-50 text-gray-500">
              <FileText className="h-8 w-8" />
              <span className="text-[10px] font-semibold tracking-wide">PDF</span>
            </span>
          </span>
          {badge}
        </button>
      ) : (
        <PhotoPage url={url} label={t('general.filePreview.open', { document: label })} onOpen={() => setOpen(true)} badge={badge} />
      )}
      {/* A photo opens the document viewer, with its zoom, turn and the rest
          (user, 2026-12-11); a PDF keeps the file view, which shows its pages. */}
      {pdf ? (
        open && <FileViewerOverlay url={url} pdf label={label} onClose={() => setOpen(false)} />
      ) : (
        <DocumentViewer
          pages={[{ key: url, label, src: url, alt: t('uploadDocument.viewer.photoNamed', { document: label }) }]}
          index={open ? 0 : null}
          onIndexChange={() => {}}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** The page while a restored upload is on its way: its size, softly pulsing, still under reduced motion. */
export function UploadedPageSkeleton({ label }: { label: string }) {
  return (
    <span
      data-uploaded-page-loading
      role="img"
      aria-busy="true"
      aria-label={label}
      className="block h-[114px] w-[88px] shrink-0 rounded-lg bg-primary/10 animate-pulse motion-reduce:animate-none motion-reduce:opacity-70"
    />
  );
}

/**
 * A photo as React Native draws it (DocumentTile; user, 2026-12-12: "RN has
 * this document cut borders on it, add it to react and flutter"): the card at
 * the page's shape, the workflow's corner, and the selfie's ring round it in
 * four parts at the small card's size (lib/document-card uploadedPageRing),
 * the tick on the box's corner, clear of the ring.
 */
function PhotoPage({ url, label, onOpen, badge }: { url: string; label: string; onOpen: () => void; badge: React.ReactNode }) {
  const box = useRef<HTMLButtonElement>(null);
  const [cap, setCap] = useState<number | undefined>(undefined);
  useEffect(() => {
    const el = box.current;
    if (el) setCap(parseCornerCap(getComputedStyle(el).getPropertyValue('--verification-radius-xl')));
  }, []);
  const g = uploadedPageRing(UPLOADED_PAGE_WIDTH, UPLOADED_PAGE_WIDTH / UPLOADED_PAGE_HEIGHT, cap);
  return (
    <button
      ref={box}
      type="button"
      data-uploaded-page
      data-uploaded-page-ring
      aria-label={label}
      onClick={onOpen}
      className="relative block shrink-0 text-foreground/25 transition-transform duration-200 ease-out hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
      style={{ width: g.box.width, height: g.box.height, padding: g.reach }}
    >
      {g.path && (
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
          <path
            d={g.path.d}
            fill="none"
            stroke="currentColor"
            strokeWidth={g.ring.line}
            strokeLinecap="round"
            strokeDasharray={g.path.dasharray}
            strokeDashoffset={g.path.dashoffset}
          />
        </svg>
      )}
      <span className="block overflow-hidden bg-white" style={{ width: g.card.width, height: g.card.height, borderRadius: g.radius }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" className="h-full w-full object-cover object-top" />
      </span>
      {badge}
    </button>
  );
}
