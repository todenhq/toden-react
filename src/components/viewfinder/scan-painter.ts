import {
  DOCUMENT_GUIDE_RADIUS as R,
  documentGuideRect,
  type GuideBand,
  type GuideRect,
} from '../../lib/document-guide';
import { roundedRectPerimeter, traceRoundedRect } from './guide-outline';

// ─── Document scan painter ──────────────────────────────────────────────────
//
// The full-screen document guide, redesigned 2026-12-02 ("mature, simpler,
// accessible"; the old one swept a glowing line and turned the frame green
// or amber). Mirrors the React Native SDK's ImmersiveGuide.
//
// One calm frame: the surround is dimmed so the document is the lit subject,
// and four white corners mark the window. Its states are told by shape and
// motion, never by colour alone:
//
//   searching          the corners breathe, so a still, dark preview still
//                      reads as a camera that is looking (still under
//                      reduced motion)
//   wrongShape/adjust  the corners stop; the instruction above says what to do
//   holding            a white line runs round the frame as the person holds
//                      still: the dwell, drawn where they are already looking
//   ready              the line closes
//
// The window is exactly documentGuideRect's: the corner gate judges and the
// crop cuts that same rectangle, so the drawing may change but never the
// geometry. Layers, back to front: scrim, dwell line, corners.

/** The corner marks' share of the window's short side, and the line weight. */
const CORNER_SHARE = 0.14;
const STROKE = 3;
const WHITE = '#FFFFFF';

/** The surround: dark enough that the document is the lit subject, and darker
 *  once the document is held, so the moment of capture reads as a focus. */
export const SCAN_SCRIM = { open: 0.5, locked: 0.62 } as const;

export interface ScanFrame {
  /** Darkness outside the guide (SCAN_SCRIM). */
  scrim: number;
  /** 0..1 opacity of the corner marks: they breathe while searching. */
  corners: number;
  /** 0..1 of the dwell line drawn round the frame. */
  dwell: number;
  /** Guide aspect (width / height). */
  aspect: number;
  /** The free band an upright guide is fitted to (documentGuideRect). */
  band?: GuideBand | null;
}

export function paintScan(
  ctx: CanvasRenderingContext2D,
  size: { width: number; height: number },
  f: ScanFrame,
): GuideRect {
  const rect = documentGuideRect(size, f.aspect, f.band);
  ctx.clearRect(0, 0, size.width, size.height);
  paintScrim(ctx, size, rect, f.scrim);
  if (f.dwell > 0.01) paintDwell(ctx, rect, f.dwell);
  paintCorners(ctx, rect, f.corners);
  return rect;
}

/** Dim everything outside the guide so the eye goes to the document. */
function paintScrim(
  ctx: CanvasRenderingContext2D,
  size: { width: number; height: number },
  rect: GuideRect,
  scrim: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, size.width, size.height);
  ctx.roundRect(rect.x, rect.y, rect.width, rect.height, R);
  // evenodd punches the guide out of the full-screen rect.
  ctx.fillStyle = `rgba(0, 0, 0, ${scrim})`;
  ctx.fill('evenodd');
  ctx.restore();
}

/** The dwell: a white line round the frame from top centre, closing as the
 *  photo is taken. Hidden at nothing, so no cap shows as a dot. */
function paintDwell(ctx: CanvasRenderingContext2D, rect: GuideRect, dwell: number) {
  const perimeter = roundedRectPerimeter(rect.width, rect.height, R);
  ctx.save();
  ctx.beginPath();
  traceRoundedRect(ctx, rect.x, rect.y, rect.width, rect.height, R);
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = STROKE;
  ctx.lineCap = 'round';
  ctx.setLineDash([perimeter * Math.min(1, dwell), perimeter]);
  ctx.stroke();
  ctx.restore();
}

/** Four white corner marks, following the window's own curve. */
function paintCorners(ctx: CanvasRenderingContext2D, rect: GuideRect, opacity: number) {
  const { x, y, width: w, height: h } = rect;
  const c = Math.min(w, h) * CORNER_SHARE;
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = STROKE;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + c);
  ctx.lineTo(x, y + R);
  ctx.quadraticCurveTo(x, y, x + R, y);
  ctx.lineTo(x + c, y);
  ctx.moveTo(x + w - c, y);
  ctx.lineTo(x + w - R, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + R);
  ctx.lineTo(x + w, y + c);
  ctx.moveTo(x + w, y + h - c);
  ctx.lineTo(x + w, y + h - R);
  ctx.quadraticCurveTo(x + w, y + h, x + w - R, y + h);
  ctx.lineTo(x + w - c, y + h);
  ctx.moveTo(x + c, y + h);
  ctx.lineTo(x + R, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - R);
  ctx.lineTo(x, y + h - c);
  ctx.stroke();
  ctx.restore();
}
