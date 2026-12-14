import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DocumentScanOverlay } from './DocumentScanOverlay';
import { DocumentGhost, type DocumentSpecimenSubject } from './DocumentGhost';
import { TopBar } from './ImmersiveControls';
import { CameraChooser, type CameraChoice } from './CameraChooser';
import { BottomBar, HintPill } from './ImmersiveBottomBar';
import type { HintTone } from './immersive-glass';
import type { DocumentFraming } from '../../lib/document-framing-gate';
import { documentGuideRect, type GuideBand } from '../../lib/document-guide';
import { immersiveGuideBand } from '../../lib/document-turn';
import {
  DESKTOP_NOTE_HEIGHT,
  SIDE_BUTTON_SIZE,
  SIDE_MARGIN,
  desktopGuideBand,
  desktopNoteBottom,
  hintTop,
  safeTop,
} from '../../lib/immersive-layout';
import { useText } from '../../i18n';
import { TURNED_HINT_ROTATION, turnedHintBox } from '../../lib/turned-hint';

// Everything drawn over the full-screen camera, laid out to match the React
// Native SDK's ImmersiveOverlay: the top bar (back, and the document pill with
// its side), the instruction under it, the guide, then the bottom row (upload,
// shutter, torch). The numbers are lib/immersive-layout.ts's.
//
// The frame itself is DocumentScanOverlay (one calm frame, redesigned
// 2026-12-02). This file is only the chrome around it.
//
// `desktop` lays the same camera out in the desktop window (2026-12-11, see
// lib/immersive-layout.ts): close at the end of the top bar, the camera
// chooser at the start of the bottom row, a note just above that row, and the
// guide fitted between the instruction and the note.

interface ViewGeometry {
  width: number;
  height: number;
  /** env(safe-area-inset-top) and -bottom, resolved to CSS pixels. */
  topInset: number;
  bottomInset: number;
}

/**
 * The view's size and its safe-area insets, measured from a probe whose
 * padding is the insets, so the band is computed from the same numbers the
 * controls are positioned with. A new object only when a number changes, so
 * nothing redraws for nothing.
 */
function useViewGeometry(probeRef: React.RefObject<HTMLDivElement | null>): ViewGeometry | null {
  const [geometry, setGeometry] = useState<ViewGeometry | null>(null);
  useLayoutEffect(() => {
    const probe = probeRef.current;
    const host = probe?.parentElement;
    if (!probe || !host) return undefined;
    const measure = () => {
      const style = getComputedStyle(probe);
      const next: ViewGeometry = {
        width: host.clientWidth,
        height: host.clientHeight,
        topInset: parseFloat(style.paddingTop) || 0,
        bottomInset: parseFloat(style.paddingBottom) || 0,
      };
      if (next.width <= 0 || next.height <= 0) return;
      setGeometry((prev) =>
        prev &&
        prev.width === next.width &&
        prev.height === next.height &&
        prev.topInset === next.topInset &&
        prev.bottomInset === next.bottomInset
          ? prev
          : next,
      );
    };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(host);
    // A rotation can change the insets without resizing the host.
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [probeRef]);
  return geometry;
}

export function ImmersiveOverlay({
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
  torch,
  hasTorch,
  onToggleTorch,
  onCapture,
  shutterBlockedReason = null,
  onBack,
  onUpload,
  primaryColor,
  onGuideBand,
  cameraChoice = null,
  desktop = false,
  onClose = null,
  note = null,
}: {
  side: 'front' | 'back';
  /** Only a document with a back has its side named in the top bar. */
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
  torch: boolean;
  hasTorch: boolean;
  onToggleTorch: () => void;
  onCapture: () => void;
  /** Why the shutter cannot take a photo yet; null when it can. */
  shutterBlockedReason?: string | null;
  onBack: (() => void) | null;
  onUpload: (() => void) | null;
  primaryColor: string;
  /** Told the free band an upright guide is fitted to, so the guide crop matches. */
  onGuideBand?: (band: GuideBand | null) => void;
  /** The cameras to choose between (CameraChooser): at the end of the top
   *  bar on a phone, at the start of the bottom row on a desktop. */
  cameraChoice?: CameraChoice | null;
  /** The desktop window's layout (see above). A phone's otherwise. */
  desktop?: boolean;
  /** Desktop: close the flow, at the end of the top bar. Null when the flow cannot be closed. */
  onClose?: (() => void) | null;
  /** Desktop: the line just above the bottom row (how the photo is taken, or what to do). */
  note?: React.ReactNode;
}) {
  const t = useText();
  const probeRef = useRef<HTMLDivElement | null>(null);
  const geometry = useViewGeometry(probeRef);
  // The band an upright guide (a turned NIN slip) is fitted to, clear of the
  // top bar and the bottom row (document-turn.ts immersiveBand). On a desktop
  // every guide is fitted into the band between the instruction and the note.
  // `geometry` is a new object only when a number changes, so the band is too.
  const band = useMemo(
    () =>
      !geometry
        ? null
        : desktop
          ? desktopGuideBand(geometry.height)
          : immersiveGuideBand(geometry.height, geometry.topInset, geometry.bottomInset),
    [geometry, desktop],
  );
  const reportBand = useRef(onGuideBand);
  reportBand.current = onGuideBand;
  useEffect(() => {
    reportBand.current?.(band);
  }, [band]);

  // A turned guide turns the hint with it (lib/turned-hint.ts), beside the
  // guide; the same rectangle the scan overlay draws.
  const turnedHint =
    guideAspect < 1 && geometry && band
      ? turnedHintBox(documentGuideRect({ width: geometry.width, height: geometry.height }, guideAspect, band))
      : null;

  return (
    <>
      {/* Measures the safe-area insets: its padding is them. */}
      <div
        ref={probeRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute left-0 top-0 h-0 w-0"
        style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      />

      {/* The sample document, under the scan overlay so the guide's corners sit
          on its edges. Keyed by side so turning over shows the other face. */}
      {showSpecimen && (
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

      <DocumentScanOverlay framing={framing} progress={progress} aspect={guideAspect} band={band} captured={captured} steady={steady} />

      <TopBar
        onBack={onBack}
        country={country}
        documentLabel={documentLabel}
        side={twoSided === false ? undefined : side}
        cameraChoice={desktop ? null : cameraChoice}
        onClose={desktop ? onClose : null}
      />

      {/* The instruction, under the top bar; beside a turned guide instead. */}
      {turnedHint ? (
        <div
          className="pointer-events-none absolute z-20 flex items-center justify-center"
          style={{
            left: turnedHint.left,
            top: turnedHint.top,
            width: turnedHint.width,
            height: turnedHint.height,
            transform: `rotate(${TURNED_HINT_ROTATION})`,
          }}
        >
          <HintPill hint={hint} tone={hintTone} primaryColor={primaryColor} maxWidth="100%" />
        </div>
      ) : (
        <div
          className="pointer-events-none absolute inset-x-0 z-20 flex justify-center"
          style={{ top: safeTop(hintTop(0)) }}
        >
          <HintPill hint={hint} tone={hintTone} primaryColor={primaryColor} maxWidth="88%" />
        </div>
      )}

      {desktop && note && (
        <div
          className="pointer-events-none absolute z-20 flex items-end justify-center"
          style={{
            left: SIDE_MARGIN,
            right: SIDE_MARGIN,
            bottom: desktopNoteBottom(),
            height: DESKTOP_NOTE_HEIGHT,
          }}
        >
          {note}
        </div>
      )}

      <BottomBar
        start={
          desktop ? (
            // Captioned with its name, already in every language.
            <CameraChooser choice={cameraChoice} size={SIDE_BUTTON_SIZE} caption={t('general.camera.switch')} />
          ) : undefined
        }
        onUpload={onUpload}
        onCapture={onCapture}
        busy={busy}
        progress={progress}
        blockedReason={shutterBlockedReason}
        hasTorch={hasTorch}
        torch={torch}
        onToggleTorch={onToggleTorch}
        primaryColor={primaryColor}
        // The dwell is drawn round the frame, where the person is looking.
        showProgress={false}
      />
    </>
  );
}
