import { useEffect, useRef, useState } from 'react';
import type { DocumentFraming } from '../../lib/document-framing-gate';
import { DOCUMENT_GUIDE_RADIUS, documentGuideRect, type GuideBand } from '../../lib/document-guide';
import { CapturedTick } from './CapturedTick';
import { cornerBreath, dwellAnimation, type DwellReport } from './guide-outline';
import { SCAN_SCRIM, paintScan } from './scan-painter';

// ─── Document scan overlay ──────────────────────────────────────────────────
//
// The guide drawn over the document camera, both full-screen and inline: one
// calm frame (scan-painter.ts, redesigned 2026-12-02 as the React Native
// scanner's ImmersiveGuide). Each state answers the question the person is
// asking, by shape and motion rather than colour:
//   searching   "is the camera working?"   the corners breathe
//   wrongShape  "why won't it take it?"    the corners stop; the pill says why
//   holding     "did it see it?"           the line runs round the frame
//   ready       "is it done?"              the line closes, then the tick

/** The person has asked for reduced motion. */
function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** How long the line takes to draw back from closed when the card moves. */
const DRAW_BACK_MS = 220;

/** The dwell's easing: linear while it runs on, eased in as it draws back. */
const easeInQuad = (t: number) => t * t;

interface Glide {
  from: number;
  to: number;
  start: number;
  duration: number;
}

export function DocumentScanOverlay({
  framing,
  progress,
  aspect,
  band = null,
  captured = false,
  steady,
}: {
  framing: DocumentFraming;
  /** 0..1 through the stability dwell. */
  progress: number;
  /** Guide rect aspect (width / height) the document should fill. */
  aspect: number;
  /** The free band an upright guide is fitted to; the sample and crop share it. */
  band?: GuideBand | null;
  /** The side was just taken: the tick shows in the frame (CapturedTick). */
  captured?: boolean;
  /**
   * The detector's own steadiness, when it is what takes the photo: the card
   * went still at `since` (performance.now) and the shot follows `ms` later.
   * The white line runs from then and closes as the photo is taken, as on the
   * mobile SDKs (user, 2026-12-11); `progress` is then not used for the line.
   */
  steady?: { since: number | null; ms: number };
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // The box, for placing the tick on the guide; the canvas measures its own.
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);

  const locked = framing === 'holding' || framing === 'ready';
  const dwell = framing === 'ready' ? 1 : locked ? Math.min(Math.max(progress, 0), 1) : 0;

  // Animation state lives in refs: this repaints every frame, and routing it
  // through React state would re-render the whole capture step 60 times a
  // second for a canvas that draws itself.
  const latest = useRef({ framing, aspect, band, steady });
  latest.current = { framing, aspect, band, steady };
  const drawnRef = useRef(0);
  const glideRef = useRef<Glide | null>(null);
  const lastReport = useRef<DwellReport | null>(null);

  // The line glides between the gate's reports at the rate the dwell is rising
  // (guide-outline.ts dwellAnimation), instead of jumping at each one.
  useEffect(() => {
    const report = { progress: dwell, at: Date.now() };
    const { toValue, duration } = dwellAnimation(lastReport.current, report);
    lastReport.current = report;
    glideRef.current = { from: drawnRef.current, to: toValue, start: performance.now(), duration };
  }, [dwell]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // The corners breathe only with motion allowed: still otherwise.
    const reduceMotion = prefersReducedMotion();

    let raf = 0;
    const startedAt = performance.now();

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { clientWidth: w, clientHeight: h } = parent;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      setBox((prev) => (prev && prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };
    resize();
    const observer = new ResizeObserver(resize);
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    let lastFrame = performance.now();
    const frame = (now: number) => {
      const s = latest.current;
      const steadyNow = s.steady?.since ?? null;
      const isLocked = s.framing === 'holding' || s.framing === 'ready' || steadyNow !== null;
      const glide = glideRef.current;
      const dt = now - lastFrame;
      lastFrame = now;
      if (s.steady) {
        // Driven by the detector's clock: from the moment the card went still
        // to the shot; drawn back quickly when it moves.
        glideRef.current = null;
        drawnRef.current = steadyNow !== null
          ? Math.min(1, Math.max(0, (now - steadyNow) / Math.max(1, s.steady.ms)))
          : Math.max(0, drawnRef.current - dt / DRAW_BACK_MS);
      } else if (glide) {
        const t = glide.duration > 0 ? Math.min(1, (now - glide.start) / glide.duration) : 1;
        const eased = glide.to === 0 ? easeInQuad(t) : t;
        drawnRef.current = glide.from + (glide.to - glide.from) * eased;
        if (t >= 1) glideRef.current = null;
      }
      paintScan(
        ctx,
        { width: canvas.clientWidth, height: canvas.clientHeight },
        {
          scrim: isLocked ? SCAN_SCRIM.locked : SCAN_SCRIM.open,
          corners: s.framing === 'none' && !reduceMotion ? cornerBreath(now - startedAt) : 1,
          dwell: drawnRef.current,
          aspect: s.aspect,
          band: s.band,
        },
      );
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  const rect = captured && box ? documentGuideRect(box, aspect, band) : null;

  return (
    <>
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />
      {rect && (
        <div
          className="pointer-events-none absolute"
          style={{
            left: rect.x,
            top: rect.y,
            width: rect.width,
            height: rect.height,
            borderRadius: DOCUMENT_GUIDE_RADIUS,
            overflow: 'hidden',
          }}
        >
          <CapturedTick />
        </div>
      )}
    </>
  );
}
