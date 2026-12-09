// ─── A captured document shown as the card it is (components/DocumentTile) ───
//
// The review tiles draw a document the way the console's result page does: the
// photo IS the card, in the document's own shape, with a real ID card's
// corners, and the selfie window's fine ring round it, cut into the same four
// parts and following the card's corners. Kept pure so the corner, the outline
// and the dashes are unit-tested.

import { SEGMENT_GAP } from './window-segments';

/** A real ID card's corner, as a share of its width (ISO/IEC 7810: 3.18 mm on 85.6 mm). */
export const CARD_CORNER = 0.037;

/** A photo with no corners of its own (a page, an entrance): one even radius. */
export const SOFT_CORNER = 16;

/**
 * The ring round a tile: the liveness window's gap (WindowRing's RING_GAP)
 * and parts gap (SEGMENT_GAP), with a finer line than the camera's 6, which
 * reads heavy at rest on a page (the console's large selfie draws it at 3).
 */
export const TILE_RING = { line: 3, gap: 7, partGap: SEGMENT_GAP, parts: 4 } as const;

/** How far the ring reaches past the card, its line included. */
export const TILE_RING_REACH = TILE_RING.gap + TILE_RING.line;

/** The workflow's own corner when nothing narrower is set (globals.css --radius). */
export const DEFAULT_CORNER_CAP = 12;

/**
 * The card's corner on screen, in pixels. A document keeps a real card's
 * corner for its width; a photo the soft radius. Never rounder than the
 * workflow's radius (`cap`): the SDK's rule for every corner it draws.
 */
export function tileCornerRadius(width: number, kind: 'card' | 'soft', cap = DEFAULT_CORNER_CAP): number {
  const own = kind === 'card' ? width * CARD_CORNER : SOFT_CORNER;
  return Math.max(0, Math.min(own, cap));
}

/**
 * A rounded rectangle's outline, clockwise from the middle of its top edge,
 * its line centred `inset` inside a `width` by `height` box, corner radius
 * `r`, with its length. Four equal dashes cut it with a gap at the middle of
 * every side, as the window ring's parts sit.
 */
export function cardOutline(width: number, height: number, inset: number, r: number): { d: string; length: number } {
  const x0 = inset;
  const y0 = inset;
  const x1 = width - inset;
  const y1 = height - inset;
  const radius = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
  const cx = width / 2;
  const n = (v: number) => Number(v.toFixed(2));
  const d =
    `M${n(cx)} ${n(y0)} H${n(x1 - radius)} A${n(radius)} ${n(radius)} 0 0 1 ${n(x1)} ${n(y0 + radius)} ` +
    `V${n(y1 - radius)} A${n(radius)} ${n(radius)} 0 0 1 ${n(x1 - radius)} ${n(y1)} ` +
    `H${n(x0 + radius)} A${n(radius)} ${n(radius)} 0 0 1 ${n(x0)} ${n(y1 - radius)} ` +
    `V${n(y0 + radius)} A${n(radius)} ${n(radius)} 0 0 1 ${n(x0 + radius)} ${n(y0)} H${n(cx)}`;
  const length = 2 * (x1 - x0 - 2 * radius) + 2 * (y1 - y0 - 2 * radius) + 2 * Math.PI * radius;
  return { d, length };
}

/**
 * The dashes that cut an outline of `length` into `parts` equal parts with a
 * gap of `gap` centred on each boundary, the first on twelve o'clock, as the
 * window ring's outlineSegments places them.
 */
export function ringDashes(length: number, parts: number, gap: number): { dasharray: string; dashoffset: number } {
  const part = length / Math.max(1, parts);
  const g = gap >= part ? 0 : gap;
  return { dasharray: `${part - g} ${g}`, dashoffset: -g / 2 };
}

/**
 * The ring round a tile `width` by `height` (the ring's box, its reach
 * included) whose card has corner `cardRadius`: the path and its dashes.
 * Null while the box is too small to hold a card.
 */
export function tileRing(
  width: number,
  height: number,
  cardRadius: number,
): { d: string; dasharray: string; dashoffset: number } | null {
  const { line, gap, partGap, parts } = TILE_RING;
  if (width <= TILE_RING_REACH * 2 || height <= TILE_RING_REACH * 2) return null;
  // The line's centre runs half a line in from the box's edge, the card's
  // corner grown by the gap and that half line.
  const outline = cardOutline(width, height, line / 2, cardRadius + gap + line / 2);
  return { d: outline.d, ...ringDashes(outline.length, parts, partGap) };
}

/** A picked photo's own shape, kept within what reads as a page or a card on screen. */
export function photoAspect(naturalWidth: number, naturalHeight: number): number | null {
  if (!(naturalWidth > 0) || !(naturalHeight > 0)) return null;
  return Math.min(1.9, Math.max(0.6, naturalWidth / naturalHeight));
}

/**
 * The workflow's corner cap in pixels, from the `--verification-radius-xl`
 * value the theme sets (`"4px"`); the SDK's own when unset or unreadable.
 */
export function parseCornerCap(value: string | null | undefined, rootFontSize = 16): number {
  const v = (value ?? '').trim();
  const n = parseFloat(v);
  if (!Number.isFinite(n) || n < 0) return DEFAULT_CORNER_CAP;
  if (v.endsWith('rem')) return n * rootFontSize;
  if (v.endsWith('px') || /^[\d.]+$/.test(v)) return n;
  return DEFAULT_CORNER_CAP;
}
