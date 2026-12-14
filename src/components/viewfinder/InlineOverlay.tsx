'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DocumentScanOverlay } from './DocumentScanOverlay';
import { DocumentGhost, type DocumentSpecimenSubject } from './DocumentGhost';
import { DocumentPill } from './ImmersiveControls';
import { CameraChooser, type CameraChoice } from './CameraChooser';
import { HintPill, Shutter, SideButton, torchCaptionKey, torchLabelKey } from './ImmersiveBottomBar';
import { useText } from '../../i18n';
import type { HintTone } from './immersive-glass';
import { Flash, FlashOff } from '../icons';
import type { DocumentFraming } from '../../lib/document-framing-gate';
import { inlineGuideBand, inlineHintTop, inlineLayout } from '../../lib/inline-layout';

// The desktop / inline viewfinder: the full-screen camera's glass controls,
// arranged inside the 16:10 box in the modal rather than over a phone screen.
//
//   top row      document pill with its side (centred), the camera chooser
//                at its end when there are two cameras or more
//   instruction  under the top row
//   guide        in the band left between them (lib/inline-layout.ts)
//   bottom row   the shutter (centred), the torch beside it if there is one
//
// It draws from the same DocumentScanOverlay and the same documentGuideRect as
// immersive, and passes the ghost, the scan overlay and (from the capture step)
// the fallback crop the same band, so all three are one rectangle that never
// sits under a control.
//
// What it deliberately does NOT carry, because the surrounding desktop chrome
// already does: the back control (the step header has one) and the upload
// escape (the caption beneath the camera has one).

/** The box's size, a new object only when a number changes. */
export function useBoxSize(probeRef: React.RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const host = probeRef.current?.parentElement;
    if (!host) return undefined;
    const measure = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (width <= 0 || height <= 0) return;
      setSize((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
    };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(host);
    return () => observer?.disconnect();
  }, [probeRef]);
  return size;
}

export function InlineOverlay({
  side,
  twoSided = true,
  captured = false,
  documentLabel,
  specimen,
  showSpecimen,
  turning = false,
  country,
  guideAspect,
  framing,
  progress,
  steady,
  hint,
  hintTone,
  busy,
  onCapture,
  shutterBlockedReason = null,
  hasTorch = false,
  torch = false,
  onToggleTorch,
  primaryColor,
  cameraChoice = null,
}: {
  side: 'front' | 'back';
  /** Only a document with a back has its side named in the top row. */
  twoSided?: boolean;
  /** The side was just taken: its tick shows in the frame. */
  captured?: boolean;
  documentLabel: string;
  /** The ID being captured, for the sample document. */
  specimen: DocumentSpecimenSubject;
  showSpecimen: boolean;
  /** Between the sides: the sample turns over in the frame (DocumentGhost). */
  turning?: boolean;
  country?: string | null;
  guideAspect: number;
  framing: DocumentFraming;
  progress: number;
  /** The detector's steadiness that takes the photo (DocumentScanOverlay `steady`). */
  steady?: { since: number | null; ms: number };
  hint: string;
  /** The colour of the instruction's icon (immersiveHintTone). */
  hintTone: HintTone;
  busy: boolean;
  onCapture: () => void;
  /** Why the shutter cannot take a photo yet; null when it can. */
  shutterBlockedReason?: string | null;
  /** A desktop camera rarely has a torch; the slot is empty without one. */
  hasTorch?: boolean;
  torch?: boolean;
  onToggleTorch?: () => void;
  primaryColor: string;
  /** The cameras to choose between, at the end of the top row (CameraChooser). */
  cameraChoice?: CameraChoice | null;
}) {
  const t = useText();
  const probeRef = useRef<HTMLDivElement | null>(null);
  const size = useBoxSize(probeRef);

  // The sizes for this box, and the band the guide is fitted into. Both are
  // derived from the box's height alone, as the capture step's crop is.
  const layout = inlineLayout(size?.height ?? 0);
  const band = useMemo(() => (size ? inlineGuideBand(size) : null), [size]);

  // The document pill, with its side, is centred and gives way first: it may
  // use the width left between one control's width each side, and truncates
  // past it (the side badge joined the pill, 2026-12-02).
  const sideWidth = layout.topRowHeight;
  const pillMax = `max(${layout.topRowHeight}px, calc(100% - ${2 * (layout.edge + sideWidth + layout.topRowGap)}px))`;

  // Three equal slots, so the shutter stays centred with or without a torch.
  const slot = 'flex flex-1 items-center justify-center';

  return (
    <>
      {/* Measures the box: its parent is the camera box. */}
      <div ref={probeRef} aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0 h-0 w-0" />

      {/* The guide is drawn only once the box is measured, so it never flashes
          on a rectangle that is not the one the controls leave room for. */}
      {band && showSpecimen && (
        <DocumentGhost
          key={side}
          aspect={guideAspect}
          band={band}
          accent={primaryColor}
          subject={specimen}
          documentFound={framing !== 'none' && framing !== 'wrongShape'}
          turnFrom={turning ? 'front' : null}
          holding={turning}
        />
      )}

      {band && (
        <DocumentScanOverlay framing={framing} progress={progress} aspect={guideAspect} band={band} captured={captured} steady={steady} />
      )}

      {/* Top row: the document and its side, centred. */}
      <div
        className="pointer-events-none absolute inset-x-0 z-20"
        style={{ top: layout.edge, height: layout.topRowHeight }}
      >
        <div className="absolute inset-x-0 top-0 flex justify-center">
          <DocumentPill
            label={documentLabel}
            country={country}
            maxWidth={pillMax}
            height={layout.topRowHeight}
            fontSize={layout.pillFontSize}
            flagClassName={layout.flagClassName}
            side={twoSided === false ? undefined : side}
          />
        </div>
        <CameraChooser
          choice={cameraChoice}
          size={layout.topRowHeight}
          className="absolute top-0"
          style={{ insetInlineEnd: layout.edge }}
        />
      </div>

      {/* The instruction, under the top row and above the guide's band. */}
      <div
        className="pointer-events-none absolute inset-x-0 z-20 flex justify-center"
        style={{ top: inlineHintTop(layout) }}
      >
        <HintPill
          hint={hint}
          tone={hintTone}
          primaryColor={primaryColor}
          maxWidth="88%"
          metrics={{
            fontSize: layout.hintFontSize,
            lineHeight: layout.hintLineHeight,
            paddingV: layout.hintPaddingV,
          }}
        />
      </div>

      {/* Bottom row: the shutter, centred, and the torch slot beside it. */}
      <div
        className="pointer-events-none absolute z-20 flex items-start justify-center"
        style={{ left: layout.edge, right: layout.edge, bottom: layout.edge, height: layout.shutterSize }}
      >
        <div className={slot} style={{ height: layout.shutterSize }} />
        <div className={slot} style={{ height: layout.shutterSize }}>
          <Shutter
            onCapture={onCapture}
            busy={busy}
            progress={progress}
            primaryColor={primaryColor}
            blockedReason={shutterBlockedReason}
            size={layout.shutterSize}
            // The dwell is drawn round the frame, where the person is looking.
            showProgress={false}
          />
        </div>
        <div className={slot} style={{ height: layout.shutterSize }}>
          {hasTorch && onToggleTorch && (
            <SideButton
              icon={torch ? Flash : FlashOff}
              caption={layout.sideCaptions ? t(torchCaptionKey(torch)) : undefined}
              label={t(torchLabelKey(torch))}
              lit={torch}
              litColour={primaryColor}
              onClick={onToggleTorch}
              size={layout.sideButtonSize}
            />
          )}
        </div>
      </div>
    </>
  );
}
