'use client';

import React, { useState } from 'react';
import { BadgeCheck, Check, FileText, RotateCcw, X, type AppIconComponent } from '../components/icons';
import { FileViewerOverlay, UploadedImageTile, isImageFile, isPdf, useObjectUrl } from '../components/UploadedFilePreview';
import { cn } from '../lib/utils';
import { useText } from '../i18n';
import { POA_CARD, PoaFlag } from './ProofOfAddressParts';

// Proof of Address after the upload: the person's own document as a page,
// tilted and ticked, with what it is, where it is from, and Replace / Remove
// as the card's foot (the chip intro's soft card, 2026-12-02, as the mobile
// SDKs). A picture is the review's document card above that (2026-12-09);
// tap it, or a PDF's page, to see it full size.

/** The page once uploaded: the person's own document in the sample's place. */
function UploadedPage({ file, label }: { file: File | null; label: string }) {
  const url = useObjectUrl(file);
  const t = useText();
  const [open, setOpen] = useState(false);
  const pdf = file ? isPdf(file) : false;
  const page = 'relative h-[114px] w-[88px] shrink-0 -rotate-2 rounded-lg bg-white shadow-md shadow-black/10';
  // Ringed in the card's own colour, so the tick sits cut out of the card.
  const badge = (
    <span className="absolute -bottom-2 -end-2 flex h-7 w-7 items-center justify-center rounded-full border-[3px] border-surface-soft bg-[var(--verification-success,#0DA211)] text-white animate-checkmark-pop">
      <Check className="h-3.5 w-3.5" />
    </span>
  );

  // After a remount the File is gone: the page stands in, still ticked.
  if (!file || !url) {
    return (
      <span className={cn(page, 'flex items-center justify-center')}>
        <FileText className="h-7 w-7 text-gray-400" />
        {badge}
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        aria-label={t('general.filePreview.open', { document: label })}
        onClick={() => setOpen(true)}
        className={cn(page, 'transition-transform duration-200 ease-out hover:rotate-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none')}
      >
        <span className="block h-full w-full overflow-hidden rounded-lg">
          {pdf ? (
            <span className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gray-50 text-gray-500">
              <FileText className="h-8 w-8" />
              <span className="text-[10px] font-semibold tracking-wide">PDF</span>
            </span>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" className="h-full w-full object-cover object-top" />
          )}
        </span>
        {badge}
      </button>
      {open && <FileViewerOverlay url={url} pdf={pdf} label={label} onClose={() => setOpen(false)} />}
    </>
  );
}

/** One of the card's two actions: half its foot, a glyph and a word. */
function Action({
  icon: Icon,
  label,
  danger = false,
  onClick,
}: {
  icon: AppIconComponent;
  label: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex min-h-[52px] flex-1 items-center justify-center gap-2 text-base font-semibold transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none',
        danger
          ? 'text-[var(--verification-error,#BD1B09)] hover:bg-[color-mix(in_srgb,var(--verification-error,#BD1B09)_8%,transparent)]'
          : 'text-primary hover:bg-primary/[0.08]',
      )}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
}

/** The card after a file: the document, what it is, and a way to change it. */
export function PoaUploadedCard({
  pickedFile,
  fileName,
  typeLabel,
  country,
  onReplace,
  onRemove,
}: {
  pickedFile: File | null;
  fileName: string | null;
  typeLabel: string;
  country: string | null;
  onReplace: () => void;
  onRemove: () => void;
}) {
  const t = useText();
  const picture = isImageFile(pickedFile);
  // One soft card: the document and what it is above a hairline, and its two
  // actions as the card's foot, split by another (2026-12-02).
  return (
    <div className={cn(POA_CARD, 'animate-fade-in')}>
      {/* A picture is shown as the review's document card, which opens the
          viewer (2026-12-09); a PDF keeps the tilted page. */}
      {picture && <UploadedImageTile file={pickedFile} label={typeLabel} className="px-4 pt-5" />}
      <div className="flex items-center gap-5 px-4 py-5">
        {!picture && <UploadedPage file={pickedFile} label={typeLabel} />}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--verification-success,#0DA211)]">
            <BadgeCheck className="h-4 w-4 shrink-0" aria-hidden />
            {t('proofOfAddress.uploaded')}
          </p>
          <p className="mt-1.5 line-clamp-2 break-all text-base font-semibold text-foreground">{fileName || typeLabel}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <PoaFlag country={country} className="h-4 w-4 shrink-0" />
            <span className="truncate">{typeLabel}</span>
          </p>
        </div>
      </div>
      <div className="flex divide-x divide-border border-t border-border">
        <Action icon={RotateCcw} label={t('proofOfAddress.replace')} onClick={onReplace} />
        <Action icon={X} label={t('proofOfAddress.remove')} danger onClick={onRemove} />
      </div>
    </div>
  );
}
