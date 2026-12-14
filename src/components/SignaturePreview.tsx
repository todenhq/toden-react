'use client';

import React from 'react';
import { PREVIEW_TILE, previewFrame, strokePath, type SignatureDrawing } from '../lib/signature';
import { useObjectUrl } from './UploadedFilePreview';
import { useRestoredMedia } from '../lib/restored-media';

/**
 * The signature that was just kept, drawn small: dark ink on a white tile, in
 * both themes, like the pad it came from. Fitted to the ink rather than to the
 * pad, so a small signature in one corner still fills the tile.
 */
export function SignaturePreview({ drawing, label }: { drawing: SignatureDrawing; label: string }) {
  const frame = previewFrame(drawing.strokes);
  return (
    <span
      role="img"
      aria-label={label}
      className="flex shrink-0 overflow-hidden rounded-lg border border-neutral-300 bg-white"
      style={{ width: PREVIEW_TILE.width, height: PREVIEW_TILE.height }}
    >
      {frame && (
        <svg viewBox={frame.viewBox} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          {drawing.strokes.map((stroke, i) => (
            <path
              key={i}
              d={strokePath(stroke)}
              fill="none"
              stroke="#111111"
              strokeWidth={frame.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </svg>
      )}
    </span>
  );
}

/**
 * A signature kept before this screen (a resume, or a phone's hand-back): no
 * strokes in hand, only its upload, which is fetched back and drawn in the
 * same white tile (lib/restored-media.ts, user 2026-12-12: "even for the
 * signature too"). The tile pulses while it comes; `fallback` (the pen mark)
 * stands in when it cannot be had.
 */
export function RestoredSignaturePreview({ mediaId, label, fallback }: { mediaId: string; label: string; fallback: React.ReactNode }) {
  const restored = useRestoredMedia(mediaId);
  const url = useObjectUrl(restored.status === 'ready' ? restored.file : null);
  if (restored.status === 'failed' || restored.status === 'idle') return <>{fallback}</>;
  const tile = 'flex shrink-0 overflow-hidden rounded-lg border border-neutral-300 bg-white';
  if (!url) {
    return (
      <span
        data-signature-loading
        role="img"
        aria-busy="true"
        aria-label={label}
        className={`${tile} animate-pulse motion-reduce:animate-none motion-reduce:opacity-70`}
        style={{ width: PREVIEW_TILE.width, height: PREVIEW_TILE.height }}
      />
    );
  }
  return (
    <span role="img" aria-label={label} className={tile} style={{ width: PREVIEW_TILE.width, height: PREVIEW_TILE.height }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" className="h-full w-full object-contain" />
    </span>
  );
}
