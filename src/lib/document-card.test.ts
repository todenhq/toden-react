import { describe, expect, it } from 'vitest';
import {
  CARD_CORNER,
  DEFAULT_CORNER_CAP,
  SOFT_CORNER,
  TILE_RING,
  TILE_RING_REACH,
  cardOutline,
  parseCornerCap,
  photoAspect,
  ringDashes,
  tileCornerRadius,
  tileRing,
} from './document-card';
import { SEGMENT_GAP } from './window-segments';
import { RING_GAP } from '../steps/liveness/WindowRing';

// The review's document card: a real ID card's corner, never rounder than the
// workflow's, and the selfie window's ring round it in four parts.

describe('the card corner', () => {
  it("is a real ID card's for its width, under the workflow's cap", () => {
    expect(tileCornerRadius(200, 'card', 12)).toBeCloseTo(200 * CARD_CORNER);
    expect(tileCornerRadius(500, 'card', 12)).toBe(12);
    expect(tileCornerRadius(500, 'card', 0)).toBe(0);
  });

  it('is one even radius for a photo, under the same cap', () => {
    expect(tileCornerRadius(300, 'soft', 24)).toBe(SOFT_CORNER);
    expect(tileCornerRadius(300, 'soft', 4)).toBe(4);
    expect(tileCornerRadius(300, 'soft')).toBe(DEFAULT_CORNER_CAP);
  });

  it("reads the workflow's cap from the theme variable, and falls back to the SDK's", () => {
    expect(parseCornerCap('4px')).toBe(4);
    expect(parseCornerCap(' 0px ')).toBe(0);
    expect(parseCornerCap('0.5rem')).toBe(8);
    expect(parseCornerCap('')).toBe(DEFAULT_CORNER_CAP);
    expect(parseCornerCap(null)).toBe(DEFAULT_CORNER_CAP);
    expect(parseCornerCap('calc(1px + 2px)')).toBe(DEFAULT_CORNER_CAP);
  });
});

describe('the ring', () => {
  it("uses the liveness window's gap and parts gap, with a finer line", () => {
    expect(TILE_RING.gap).toBe(RING_GAP);
    expect(TILE_RING.partGap).toBe(SEGMENT_GAP);
    expect(TILE_RING.parts).toBe(4);
    expect(TILE_RING.line).toBeLessThan(6);
    expect(TILE_RING_REACH).toBe(TILE_RING.gap + TILE_RING.line);
  });

  it('follows a rounded rectangle from twelve o’clock, its length the perimeter', () => {
    const o = cardOutline(100, 60, 0, 10);
    expect(o.d.startsWith('M50 0 H90 A10 10 0 0 1 100 10')).toBe(true);
    expect(o.d.endsWith('H50')).toBe(true);
    expect(o.length).toBeCloseTo(2 * 80 + 2 * 40 + 2 * Math.PI * 10);
  });

  it('never draws a corner larger than half a side', () => {
    const o = cardOutline(40, 20, 0, 50);
    expect(o.length).toBeCloseTo(2 * (40 - 20) + 2 * Math.PI * 10);
  });

  it('cuts the outline into equal parts with the gap centred on twelve o’clock', () => {
    expect(ringDashes(400, 4, 12)).toEqual({ dasharray: '88 12', dashoffset: -6 });
    // A gap that would swallow its part is no gap.
    expect(ringDashes(40, 4, 12)).toEqual({ dasharray: '10 0', dashoffset: -0 });
  });

  it("is drawn round the card's own corner, grown by the gap", () => {
    const ring = tileRing(220, 140, 8)!;
    const r = 8 + TILE_RING.gap + TILE_RING.line / 2;
    expect(ring.d).toContain(`A${r} ${r}`);
    expect(ring.dashoffset).toBe(-TILE_RING.partGap / 2);
    expect(tileRing(TILE_RING_REACH * 2, 100, 8)).toBeNull();
  });
});

describe("a picked photo's shape", () => {
  it('is its own, kept between a tall page and a long slip', () => {
    expect(photoAspect(1600, 1200)).toBeCloseTo(4 / 3);
    expect(photoAspect(100, 1000)).toBe(0.6);
    expect(photoAspect(5000, 1000)).toBe(1.9);
    expect(photoAspect(0, 10)).toBeNull();
  });
});
