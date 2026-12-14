'use client';

import React from 'react';
import { BadgeCheck, RotateCcw, X, type AppIconComponent } from './icons';
import { UploadedDocumentPage } from './UploadedDocumentPage';
import { cn } from '../lib/utils';
import { useText } from '../i18n';

// ─── An uploaded document, as proof of address shows it ──────────────────────
//
// The person's own document as the small ticked page (UploadedDocumentPage;
// tap it to see it full size), "Document uploaded", the file's name and a
// line saying what it is, then Replace and Remove as the card's foot. One card
// for proof of address, the supporting documents and the company documents
// (user, 2026-12-12: "the preview should look like the preview from POA"), so
// the three cannot drift. Each step keeps its own words under the name and
// its own actions. RN components/UploadedDocumentCard and Flutter
// widgets/uploaded_document_card.dart are the same card.

/** The soft card proof of address has always been (ProofOfAddressParts POA_CARD). */
export const UPLOADED_CARD = 'w-full overflow-hidden rounded-2xl bg-surface-soft transition-colors duration-150';

/** One of the card's two actions: half its foot, a glyph and a word. */
function Action({
  icon: Icon,
  label,
  ariaLabel,
  danger = false,
  onClick,
}: {
  icon: AppIconComponent;
  label: string;
  ariaLabel?: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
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

export function UploadedDocumentCard({
  file,
  mediaId,
  fileName,
  label,
  detail,
  replaceLabel,
  removeLabel,
  onReplace,
  onRemove,
  className,
  ringClassName,
}: {
  /** The in-memory File (null after a remount lost it): the page shows it. */
  file: File | null;
  /** The upload's id: a restored one with no File is fetched back to be shown (lib/restored-media.ts). */
  mediaId?: string | null;
  /** The file's name; the document's label when there is none. */
  fileName: string | null;
  /** What the document is: the viewer's title, and the name when there is no file name. */
  label: string;
  /** The line under the name: what it is, in the step's own words. */
  detail?: React.ReactNode;
  /** Spoken names for Replace and Remove, naming the document. */
  replaceLabel?: string;
  removeLabel?: string;
  onReplace: () => void;
  onRemove: () => void;
  /** The card's surface, where it sits on the soft surface already. */
  className?: string;
  /** The tick's ring, in the colour the card is. */
  ringClassName?: string;
}) {
  const t = useText();
  return (
    <div className={cn(UPLOADED_CARD, 'animate-fade-in', className)}>
      <div className="flex items-center gap-5 px-4 py-5">
        <UploadedDocumentPage file={file} mediaId={mediaId} label={label} ringClassName={ringClassName} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--verification-success,#0DA211)]">
            <BadgeCheck className="h-4 w-4 shrink-0" aria-hidden />
            {t('proofOfAddress.uploaded')}
          </p>
          <p className="mt-1.5 line-clamp-2 break-all text-base font-semibold text-foreground">{fileName || label}</p>
          {detail ? <div className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">{detail}</div> : null}
        </div>
      </div>
      <div className="flex divide-x divide-border border-t border-border">
        <Action icon={RotateCcw} label={t('proofOfAddress.replace')} ariaLabel={replaceLabel} onClick={onReplace} />
        <Action icon={X} label={t('proofOfAddress.remove')} ariaLabel={removeLabel} danger onClick={onRemove} />
      </div>
    </div>
  );
}
