import { describe, expect, it } from 'vitest';
import {
  CARD_GUIDE_ASPECT,
  NIN_SLIP_GUIDE_ASPECT,
  PASSPORT_GUIDE_ASPECT,
  documentCropRect,
  documentGuideRect,
} from './document-guide';
import { immersiveBand, immersiveGuideBand } from './document-turn';
import {
  BOTTOM_ROW_HEIGHT,
  DESKTOP_NOTE_GAP,
  DESKTOP_NOTE_HEIGHT,
  DESKTOP_NOTE_LINE_HEIGHT,
  DESKTOP_NOTE_PADDING_V,
  GUIDE_GAP_ABOVE_CONTROLS,
  GUIDE_GAP_BELOW_HINT,
  GUIDE_GAP_BELOW_TOP_BAR,
  HINT_LINE_HEIGHT,
  HINT_MAX_HEIGHT,
  HINT_PADDING_V,
  TOP_BAR_HEIGHT,
  bottomRowReserve,
  desktopGuideBand,
  desktopNoteBottom,
  hintBottom,
  hintTop,
  safeBottom,
  safeTop,
  topBarTop,
} from './immersive-layout';
import { inlineGuideBand } from './inline-layout';
import { turnedHintBox } from './turned-hint';
import { immersiveHintTone, primaryOnDark } from '../components/viewfinder/immersive-glass';

// The full-screen document camera: top bar, instruction, guide, bottom row.
// The guide must keep clear of both, with the stated gaps, on every phone.
// Mirrors the React Native SDK's __tests__/immersiveLayout.test.ts.

const PHONES = [
  { name: 'iPhone 15', width: 393, height: 852, top: 56, bottom: 34 },
  { name: 'iPhone 16 Pro Max', width: 440, height: 956, top: 56, bottom: 34 },
  { name: 'iPhone SE', width: 375, height: 667, top: 56, bottom: 0 },
  { name: 'small Android', width: 360, height: 740, top: 32, bottom: 16 },
];

const UPRIGHT_SLIP = 1 / NIN_SLIP_GUIDE_ASPECT;

describe('the layout rhythm', () => {
  it('puts the top bar 16 under the safe inset, as far as the sides, and the instruction 12 under the bar', () => {
    expect(topBarTop(56)).toBe(72);
    expect(hintTop(56)).toBe(72 + TOP_BAR_HEIGHT + 12);
    expect(HINT_MAX_HEIGHT).toBe(2 * HINT_LINE_HEIGHT + 2 * HINT_PADDING_V);
  });

  it('sits the bottom row 16 above the safe inset, captions included', () => {
    // Shutter 80; the 52 side buttons centred on it with a 6 gap and a 16 caption below.
    expect(BOTTOM_ROW_HEIGHT).toBe(88);
    expect(bottomRowReserve(34)).toBe(34 + 16 + 88);
  });

  it('positions the controls against env(safe-area-inset-*)', () => {
    expect(safeTop(hintTop(0))).toBe('calc(env(safe-area-inset-top) + 72px)');
    expect(safeBottom(16)).toBe('calc(env(safe-area-inset-bottom) + 16px)');
  });

  it('reserves the top bar + 16 and the bottom row + 24 for an upright guide', () => {
    expect(immersiveBand(56, 34)).toEqual({ topReserve: 56 + 76, bottomReserve: 34 + 128 });
    expect(immersiveGuideBand(852, 56, 34)).toEqual({ top: 132, bottom: 852 - 162 });
  });
});

describe.each(PHONES)('the guide on $name', (phone) => {
  const view = { width: phone.width, height: phone.height };
  const band = immersiveGuideBand(phone.height, phone.top, phone.bottom);

  it('stands a turned NIN slip 16 below the top bar and 24 above the bottom row, centred between', () => {
    const g = documentGuideRect(view, UPRIGHT_SLIP, band);
    const above = g.y - (topBarTop(phone.top) + TOP_BAR_HEIGHT);
    const below = phone.height - bottomRowReserve(phone.bottom) - (g.y + g.height);
    expect(above).toBeGreaterThanOrEqual(GUIDE_GAP_BELOW_TOP_BAR - 0.001);
    expect(below).toBeGreaterThanOrEqual(GUIDE_GAP_ABOVE_CONTROLS - 0.001);
    expect(above - GUIDE_GAP_BELOW_TOP_BAR).toBeCloseTo(below - GUIDE_GAP_ABOVE_CONTROLS, 5);
    expect(g.height / g.width).toBeCloseTo(NIN_SLIP_GUIDE_ASPECT, 5);
  });

  it('leaves room beside a turned slip for its one-line hint', () => {
    const g = documentGuideRect(view, UPRIGHT_SLIP, band);
    expect(turnedHintBox(g).height).toBeGreaterThanOrEqual(HINT_LINE_HEIGHT + 2 * HINT_PADDING_V);
  });

  it.each([
    ['card', CARD_GUIDE_ASPECT],
    ['passport', PASSPORT_GUIDE_ASPECT],
  ])('keeps a %s guide 16 below a two-line instruction and 24 above the bottom row', (_, aspect) => {
    // The band the overlay passes: a landscape guide is centred, as React Native draws it.
    const g = documentGuideRect(view, aspect, band);
    expect(g.y - hintBottom(phone.top)).toBeGreaterThanOrEqual(GUIDE_GAP_BELOW_HINT);
    expect(phone.height - bottomRowReserve(phone.bottom) - (g.y + g.height)).toBeGreaterThanOrEqual(
      GUIDE_GAP_ABOVE_CONTROLS,
    );
  });
});

describe('a landscape guide on a 393 x 852 phone', () => {
  // React Native's guideRect: centred in the view with no upward nudge and no
  // height cap, inside the free band between the top bar and the bottom row.
  const view = { width: 393, height: 852 };
  const band = immersiveGuideBand(852, 59, 34);

  it.each([
    ['card', CARD_GUIDE_ASPECT],
    ['passport', PASSPORT_GUIDE_ASPECT],
  ])('centres a %s guide exactly, inside the band', (_, aspect) => {
    const g = documentGuideRect(view, aspect, band);
    expect(g.y + g.height / 2).toBeCloseTo(view.height / 2, 9);
    expect(g.x + g.width / 2).toBeCloseTo(view.width / 2, 9);
    expect(g.width).toBeCloseTo(view.width * 0.88, 9);
    expect(g.height).toBeCloseTo(g.width / aspect, 9);
    expect(g.y).toBeGreaterThanOrEqual(band.top);
    expect(g.y + g.height).toBeLessThanOrEqual(band.bottom);
  });

  it('crops the rectangle the immersive overlay draws', () => {
    const frame = { width: 1080, height: 1920 };
    const g = documentGuideRect(view, CARD_GUIDE_ASPECT, band);
    const crop = documentCropRect({ frame, view, aspect: CARD_GUIDE_ASPECT, band })!;
    const f = Math.max(view.width / frame.width, view.height / frame.height);
    expect(crop.y).toBeCloseTo((g.y + (frame.height * f - view.height) / 2) / f, 0);
    expect(crop.height).toBeCloseTo(g.height / f, 0);
  });
});

describe('immersiveHintTone', () => {
  const base = { hint: 'searching' as const, framing: 'none' as const, hintIsAction: false, blocked: false };

  it('is neutral while searching', () => {
    expect(immersiveHintTone(base)).toBe('neutral');
  });

  it('is an action when the gate asks for one or holds the shutter', () => {
    expect(immersiveHintTone({ ...base, hint: 'moveCloser', framing: 'adjust', hintIsAction: true })).toBe('action');
    expect(immersiveHintTone({ ...base, blocked: true, framing: 'ready' })).toBe('action');
  });

  it('warns for too dark and the wrong document', () => {
    expect(immersiveHintTone({ ...base, hint: 'moreLight', hintIsAction: true })).toBe('warning');
    expect(immersiveHintTone({ ...base, hint: 'wrongDocument', hintIsAction: true })).toBe('warning');
    expect(immersiveHintTone({ ...base, framing: 'wrongShape' })).toBe('warning');
  });

  it('is ready while holding', () => {
    expect(immersiveHintTone({ ...base, hint: 'holdStill', framing: 'holding' })).toBe('ready');
    expect(immersiveHintTone({ ...base, hint: 'captured', framing: 'ready' })).toBe('ready');
  });
});

describe('primaryOnDark', () => {
  it('lifts the brand colour towards white and leaves other formats alone', () => {
    expect(primaryOnDark('#5645F5')).not.toBe('#5645F5');
    expect(primaryOnDark('#000000')).toBe('#595959');
    expect(primaryOnDark('rgb(1,2,3)')).toBe('rgb(1,2,3)');
  });
});

// The same camera filling the desktop window (2026-12-11): the window is 40vw
// wide from xl up and at least min(720px, 86vh) tall while the camera shows
// (DocumentCaptureStep); between 1024 and 1280 it is a full-screen sheet.
const DESKTOPS = [
  { name: '1440 x 900', width: 576, height: 720, screenHeight: 900 },
  { name: '1280 x 720', width: 512, height: Math.min(720, 0.86 * 720), screenHeight: 720 },
  { name: '1920 x 1080', width: 768, height: 720, screenHeight: 1080 },
  { name: '1100 x 800 (full-screen sheet)', width: 1100, height: 800, screenHeight: 800 },
];

describe('the desktop layout', () => {
  it('fits the guide 16 under a two-line instruction and 24 over the note above the bottom row', () => {
    const band = desktopGuideBand(720);
    expect(band.top).toBe(hintBottom(0) + GUIDE_GAP_BELOW_HINT);
    expect(desktopNoteBottom()).toBe(16 + BOTTOM_ROW_HEIGHT + DESKTOP_NOTE_GAP);
    expect(band.bottom).toBe(720 - (desktopNoteBottom() + DESKTOP_NOTE_HEIGHT + GUIDE_GAP_ABOVE_CONTROLS));
    expect(band.fitLandscape).toBe(true);
  });

  it('keeps room in the note for two lines of text, or a 44 button', () => {
    expect(DESKTOP_NOTE_HEIGHT).toBe(2 * DESKTOP_NOTE_LINE_HEIGHT + 2 * DESKTOP_NOTE_PADDING_V);
    expect(DESKTOP_NOTE_HEIGHT).toBeGreaterThanOrEqual(TOP_BAR_HEIGHT);
  });
});

describe.each(DESKTOPS)('the desktop guide in a $name window', (screen) => {
  const view = { width: screen.width, height: screen.height };
  const band = desktopGuideBand(screen.height);

  it.each([
    ['card', CARD_GUIDE_ASPECT],
    ['passport', PASSPORT_GUIDE_ASPECT],
    ['NIN slip', NIN_SLIP_GUIDE_ASPECT],
  ])('draws a landscape %s guide clear of the instruction and the note, centred, true to shape', (_, aspect) => {
    const g = documentGuideRect(view, aspect, band);
    expect(g.y).toBeGreaterThanOrEqual(band.top - 1e-9);
    expect(g.y + g.height).toBeLessThanOrEqual(band.bottom + 1e-9);
    expect(g.width).toBeLessThanOrEqual(view.width * 0.88 + 1e-9);
    expect(g.width / g.height).toBeCloseTo(aspect, 9);
    expect(g.x + g.width / 2).toBeCloseTo(view.width / 2, 9);
    // As large as the band allows: the full share of the width, or the band's height.
    expect(Math.max(g.width / (view.width * 0.88), g.height / (band.bottom - band.top))).toBeCloseTo(1, 9);
  });

  it('is larger than the inline 16:10 box the desktop camera used to sit in', () => {
    // The column less the body's padding, held to the window's height
    // (maxWidth: calc((100dvh - 21rem) * 1.6)).
    const boxWidth = Math.min(screen.width - 48, (screen.screenHeight - 336) * 1.6);
    const box = { width: boxWidth, height: boxWidth / 1.6 };
    const before = documentGuideRect(box, PASSPORT_GUIDE_ASPECT, inlineGuideBand(box));
    const after = documentGuideRect(view, PASSPORT_GUIDE_ASPECT, band);
    expect(after.width * after.height).toBeGreaterThan(1.4 * before.width * before.height);
  });

  it('crops the rectangle it draws', () => {
    const frame = { width: 1920, height: 1080 };
    const g = documentGuideRect(view, CARD_GUIDE_ASPECT, band);
    const crop = documentCropRect({ frame, view, aspect: CARD_GUIDE_ASPECT, band })!;
    const f = Math.max(view.width / frame.width, view.height / frame.height);
    expect(crop.x).toBeCloseTo((g.x + (frame.width * f - view.width) / 2) / f, 0);
    expect(crop.y).toBeCloseTo((g.y + (frame.height * f - view.height) / 2) / f, 0);
    expect(crop.width).toBeCloseTo(g.width / f, 0);
  });
});
