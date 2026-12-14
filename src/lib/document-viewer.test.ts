import { describe, expect, it } from 'vitest';
import {
  DOUBLE_TAP_ZOOM,
  FIT_VIEW,
  MAX_ZOOM,
  MIN_ZOOM,
  VIEWER_INSET,
  ZOOM_STEP,
  clampPan,
  clampZoom,
  doubleTapView,
  fitView,
  fittedSize,
  isDoubleTap,
  panBy,
  restingView,
  rotateView,
  shownSize,
  stepIn,
  stepOut,
  swipeCloses,
  swipeProgress,
  turnFitScale,
  viewTransform,
  wheelZoomFactor,
  zoomAbout,
  type ViewState,
  viewAtRest,
} from './document-viewer';

// The viewer's zoom, pan and turns (components/DocumentViewer). An ID card
// photo, 1586 by 1000, on a phone's stage, 360 by 600.
const natural = { w: 1586, h: 1000 };
const stage = { w: 360, h: 600 };
const fitted = fittedSize(natural, stage);
const o = { x: 0, y: 0 };

describe('fit', () => {
  it('contains the picture in the stage', () => {
    expect(fitted.w).toBeCloseTo(stage.w - 2 * VIEWER_INSET);
    expect(fitted.h).toBeCloseTo((stage.w - 2 * VIEWER_INSET) * (1000 / 1586));
    expect(fittedSize({ w: 0, h: 10 }, stage)).toEqual({ w: 0, h: 0 });
  });

  // User, 2026-12-11: a supporting document's page sat small in a big black
  // window. Fit fills the whole stage: no margin inside it, one side meeting
  // the stage's, never cropped, the picture's own shape kept.
  it('fills the whole stage: a portrait page or a landscape card meets one side of it, uncropped', () => {
    expect(VIEWER_INSET).toBe(0);
    const page = { w: 850, h: 1100 };
    const card = { w: 1586, h: 1000 };
    for (const s of [
      { w: 1000, h: 515 }, // a desktop window
      { w: 390, h: 560 }, // a phone upright
      { w: 844, h: 141 }, // a phone on its side
    ]) {
      for (const pic of [page, card]) {
        const f = fittedSize(pic, s);
        expect(Math.max(f.w / s.w, f.h / s.h)).toBeCloseTo(1);
        expect(f.w).toBeLessThanOrEqual(s.w + 1e-6);
        expect(f.h).toBeLessThanOrEqual(s.h + 1e-6);
        expect(f.w / f.h).toBeCloseTo(pic.w / pic.h);
      }
    }
    // A portrait page on a desktop window is as tall as the stage.
    expect(fittedSize(page, { w: 1000, h: 515 }).h).toBeCloseTo(515);
  });

  it('fits a turned picture again: its width on screen is its height', () => {
    const k = turnFitScale(fitted, stage, 1);
    const shown = shownSize(fitted, stage, { ...FIT_VIEW, turns: 1 });
    expect(shown.w).toBeCloseTo(fitted.h * k);
    // Turned on a tall stage, the long side runs down it and fills the width or the height.
    expect(Math.max(shown.w / (stage.w - 2 * VIEWER_INSET), shown.h / (stage.h - 2 * VIEWER_INSET))).toBeCloseTo(1);
    expect(turnFitScale(fitted, stage, 0)).toBe(1);
    expect(turnFitScale(fitted, stage, 2)).toBe(1);
    expect(turnFitScale(fitted, stage, 5)).toBeCloseTo(k);
  });

  it('Fit to screen brings back the whole picture and keeps the turn', () => {
    const zoomed: ViewState = { zoom: 3, pan: { x: 40, y: -20 }, turns: 3 };
    expect(fitView(zoomed)).toEqual({ zoom: 1, pan: { x: 0, y: 0 }, turns: 3 });
  });
});

describe('zoom bounds', () => {
  it('runs from fitted to five times', () => {
    expect(MIN_ZOOM).toBe(1);
    expect(MAX_ZOOM).toBe(5);
    expect(clampZoom(0.2)).toBe(1);
    expect(clampZoom(9)).toBe(5);
  });

  it('steps in and out by the same factor, snapping back to fitted', () => {
    const a = stepIn(FIT_VIEW, fitted, stage);
    expect(a.zoom).toBeCloseTo(ZOOM_STEP);
    let v = a;
    for (let i = 0; i < 10; i++) v = stepIn(v, fitted, stage);
    expect(v.zoom).toBe(MAX_ZOOM);
    expect(stepOut(a, fitted, stage)).toEqual({ ...FIT_VIEW });
    expect(stepOut(FIT_VIEW, fitted, stage).zoom).toBe(1);
  });

  it('keeps the point under a pinch or the wheel where it was', () => {
    const at = { x: 60, y: 10 };
    const v = zoomAbout(FIT_VIEW, 2, at, at, fitted, stage);
    // The point's place on the picture, before and after.
    expect((at.x - v.pan.x) / v.zoom).toBeCloseTo(at.x / 1);
    expect(v.zoom).toBe(2);
  });

  it('pans with a pinch whose fingers move', () => {
    const v = zoomAbout(FIT_VIEW, 3, o, { x: 30, y: 0 }, fitted, stage);
    expect(v.pan.x).toBeCloseTo(30);
  });

  it('turns a wheel notch into a gentle step, either way', () => {
    expect(wheelZoomFactor(-100)).toBeGreaterThan(1);
    expect(wheelZoomFactor(100)).toBeLessThan(1);
    expect(wheelZoomFactor(-100)).toBeCloseTo(1 / wheelZoomFactor(100));
    expect(wheelZoomFactor(-1000)).toBe(wheelZoomFactor(-100));
  });
});

describe('pan', () => {
  it('cannot move a fitted picture', () => {
    expect(panBy(FIT_VIEW, 100, 100, fitted, stage).pan).toEqual({ x: 0, y: 0 });
  });

  it('stops where an edge of a zoomed picture meets the stage', () => {
    const v: ViewState = { zoom: 4, pan: o, turns: 0 };
    const shown = shownSize(fitted, stage, v);
    const far = panBy(v, 10_000, -10_000, fitted, stage).pan;
    expect(far.x).toBeCloseTo((shown.w - stage.w) / 2);
    // Four times a 207px tall card is 828, taller than the 600 stage.
    expect(far.y).toBeCloseTo(-(shown.h - stage.h) / 2);
  });

  it('keeps a picture smaller than the stage centred on that axis', () => {
    expect(clampPan({ x: 50, y: 50 }, { w: 300, h: 900 }, stage)).toEqual({ x: 0, y: 50 });
  });
});

describe('double tap', () => {
  it('zooms in about the point, then back to fitted', () => {
    const at = { x: -40, y: 20 };
    const zoomed = doubleTapView(FIT_VIEW, at, fitted, stage);
    expect(zoomed.zoom).toBe(DOUBLE_TAP_ZOOM);
    expect(doubleTapView(zoomed, at, fitted, stage)).toEqual({ ...FIT_VIEW });
  });

  it('is two taps close in time and place', () => {
    expect(isDoubleTap(null, { t: 0, x: 0, y: 0 })).toBe(false);
    expect(isDoubleTap({ t: 0, x: 0, y: 0 }, { t: 250, x: 10, y: 5 })).toBe(true);
    expect(isDoubleTap({ t: 0, x: 0, y: 0 }, { t: 400, x: 0, y: 0 })).toBe(false);
    expect(isDoubleTap({ t: 0, x: 0, y: 0 }, { t: 100, x: 80, y: 0 })).toBe(false);
  });
});

describe('rotate', () => {
  it('turns a quarter clockwise each time and goes back to fitted', () => {
    const zoomed: ViewState = { zoom: 3, pan: { x: 10, y: 10 }, turns: 0 };
    expect(rotateView(zoomed)).toEqual({ zoom: 1, pan: { x: 0, y: 0 }, turns: 1 });
  });

  it('counts on rather than wrapping, so the fourth turn still goes clockwise', () => {
    let v = FIT_VIEW;
    for (let i = 0; i < 4; i++) v = rotateView(v);
    expect(v.turns).toBe(4);
    expect(viewTransform(v, fitted, stage)).toContain('rotate(360deg)');
  });

  it('is carried by one transform with the zoom and the pan', () => {
    const v: ViewState = { zoom: 2, pan: { x: 12, y: -8 }, turns: 1 };
    const k = turnFitScale(fitted, stage, 1) * 2;
    expect(viewTransform(v, fitted, stage, 30)).toBe(
      `translate(12px, 22px) rotate(90deg) scale(${Number(k.toFixed(3))})`,
    );
  });
});

describe('swipe down to close', () => {
  it('follows the finger to a full fade at 40% of the stage', () => {
    expect(swipeProgress(0, 600)).toBe(0);
    expect(swipeProgress(120, 600)).toBeCloseTo(0.5);
    expect(swipeProgress(-50, 600)).toBe(0);
    expect(swipeProgress(1000, 600)).toBe(1);
  });

  it('closes on a long pull or a quick flick, never on a pull up', () => {
    expect(swipeCloses(140, 0, 600)).toBe(true);
    expect(swipeCloses(60, 0.2, 600)).toBe(false);
    expect(swipeCloses(60, 0.9, 600)).toBe(true);
    expect(swipeCloses(20, 2, 600)).toBe(false);
    expect(swipeCloses(-200, 2, 600)).toBe(false);
  });
});

describe('before the card turns over', () => {
  it('is at rest only fitted, centred and upright', () => {
    expect(viewAtRest(FIT_VIEW)).toBe(true);
    expect(viewAtRest({ zoom: 1, pan: { x: 0, y: 0 }, turns: 4 })).toBe(true);
    expect(viewAtRest({ zoom: 2, pan: { x: 0, y: 0 }, turns: 0 })).toBe(false);
    expect(viewAtRest({ zoom: 1, pan: { x: 3, y: 0 }, turns: 0 })).toBe(false);
    expect(viewAtRest({ zoom: 1, pan: { x: 0, y: 0 }, turns: 1 })).toBe(false);
  });

  it('goes back to fitted and upright, turning on clockwise rather than spinning back', () => {
    expect(restingView({ zoom: 3, pan: { x: 40, y: -10 }, turns: 1 })).toEqual({ zoom: 1, pan: { x: 0, y: 0 }, turns: 4 });
    expect(restingView({ zoom: 1, pan: { x: 0, y: 0 }, turns: 6 })).toEqual({ zoom: 1, pan: { x: 0, y: 0 }, turns: 8 });
    expect(restingView({ zoom: 2, pan: { x: 5, y: 5 }, turns: 4 })).toEqual({ zoom: 1, pan: { x: 0, y: 0 }, turns: 4 });
  });
});
