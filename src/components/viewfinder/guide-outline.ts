// The document guide's outline, as geometry (components/viewfinder/scan-painter.ts).
// Mirrors the React Native SDK's components/viewfinder/guideOutline.ts.

/** PURE. The length of a rounded rectangle's outline, for the dwell's line. */
export function roundedRectPerimeter(width: number, height: number, radius: number): number {
  return 2 * (width + height) - 8 * radius + 2 * Math.PI * radius;
}

/** A path the outline can be traced into: a canvas context or a Path2D. */
export interface OutlineSink {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void;
  closePath(): void;
}

/**
 * The outline as one path from top centre, clockwise, so the dwell starts
 * where the eye starts and closes back on itself (2026-12-02).
 */
export function traceRoundedRect(p: OutlineSink, x: number, y: number, w: number, h: number, r: number): void {
  p.moveTo(x + w / 2, y);
  p.lineTo(x + w - r, y);
  p.quadraticCurveTo(x + w, y, x + w, y + r);
  p.lineTo(x + w, y + h - r);
  p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  p.lineTo(x + r, y + h);
  p.quadraticCurveTo(x, y + h, x, y + h - r);
  p.lineTo(x, y + r);
  p.quadraticCurveTo(x, y, x + r, y);
  p.closePath();
}

/** PURE. The same outline as SVG path data, for anything drawn in SVG. */
export function roundedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  const cx = x + w / 2;
  return [
    `M${cx},${y}`,
    `L${x + w - r},${y} Q${x + w},${y} ${x + w},${y + r}`,
    `L${x + w},${y + h - r} Q${x + w},${y + h} ${x + w - r},${y + h}`,
    `L${x + r},${y + h} Q${x},${y + h} ${x},${y + h - r}`,
    `L${x},${y + r} Q${x},${y} ${x + r},${y}`,
    'Z',
  ].join(' ');
}

/** One report of the dwell: how far it was, and when. */
export interface DwellReport {
  progress: number;
  at: number;
}

/**
 * PURE. How to animate the dwell's line after a new report.
 *
 * The dwell fills at a steady rate from the moment the document is held, but it
 * is reported only as often as a frame is read (a few times a second, unevenly),
 * so drawing each report jumped the line forward in steps. Instead the line
 * runs on towards the end at the rate the reports show, and each report
 * corrects it: steady, and never far from the truth. A lost document draws the
 * line back quickly; a taken photo closes it at once (2026-12-02).
 */
export function dwellAnimation(
  previous: DwellReport | null,
  next: DwellReport,
): { toValue: number; duration: number } {
  if (next.progress <= 0) return { toValue: 0, duration: 180 };
  if (next.progress >= 1) return { toValue: 1, duration: 140 };
  const rising = previous && previous.progress > 0 && next.progress > previous.progress && next.at > previous.at;
  if (!rising) return { toValue: next.progress, duration: 220 };
  const rate = (next.progress - previous.progress) / (next.at - previous.at);
  const remaining = (1 - next.progress) / rate;
  return { toValue: 1, duration: Math.round(Math.min(Math.max(remaining, 120), 4000)) };
}

/** PURE. The corners' opacity while searching: 1 down to 0.45 and back over 1.8s, eased. */
export function cornerBreath(elapsedMs: number): number {
  const phase = (elapsedMs % 1800) / 1800;
  return 0.725 + 0.275 * Math.cos(phase * 2 * Math.PI);
}
