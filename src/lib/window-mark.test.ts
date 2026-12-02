import { describe, expect, it } from 'vitest';
import { WINDOW_MARK_EDGE, WINDOW_MARK_LIGHT, WINDOW_MARK_SOLID, windowMarkPlacement } from './window-mark';

const alpha = (rgba: string) => Number(rgba.match(/[\d.]+\)$/)![0].slice(0, -1));

describe('the Toden mark in the liveness window', () => {
  it('fills the window and a little more, centred across it', () => {
    const { x, size } = windowMarkPlacement({ width: 280, height: 370 });
    // The drawn part (70% of the square) is 110% of the window.
    expect(size * 0.7).toBeCloseTo(280 * 1.1);
    expect(x + size / 2).toBeCloseTo(140);
  });

  it('is fainter than the console sign-in page draws it, so the face shows through', () => {
    expect(alpha(WINDOW_MARK_SOLID)).toBeLessThan(0.06);
    expect(alpha(WINDOW_MARK_LIGHT)).toBeLessThan(0.035);
    expect(alpha(WINDOW_MARK_EDGE)).toBeLessThan(0.16);
  });
});

describe('the Toden mark on a white-label flow (2026-12-02)', () => {
  it('is not drawn when the attribution is the organisation\'s own, whatever the theme', async () => {
    const { readFileSync } = await import('node:fs');
    const mark = readFileSync(new URL('../steps/liveness/WindowMark.tsx', import.meta.url).pathname, 'utf8');
    expect(mark).toMatch(/const whiteLabel = needsProcessorDisclosure\(/);
    expect(mark).toMatch(/if \(whiteLabel\) return null;/);
    expect(mark).not.toMatch(/useIsDark/);
  });
});
