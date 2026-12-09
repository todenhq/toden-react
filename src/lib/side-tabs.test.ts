import { describe, expect, it } from 'vitest';

import { SIDE_TABS_EASE, SIDE_TABS_MS, pillTransform, tabKeyTarget } from './side-tabs';

// The Front / Back switch (user, 2026-12-09: "a smooth animation between the
// front/back tab"): a tab list whose pill slides.

describe('the slide', () => {
  it('is the mobile SDKs’ length and curve, inside 250-320 ms', () => {
    expect(SIDE_TABS_MS).toBe(280);
    expect(SIDE_TABS_EASE).toBe('cubic-bezier(0.23, 1, 0.32, 1)');
  });
});

describe('pillTransform', () => {
  it('moves the pill one tab along per tab', () => {
    expect(pillTransform(0)).toBe('translateX(0%)');
    expect(pillTransform(1)).toBe('translateX(100%)');
    expect(pillTransform(2)).toBe('translateX(200%)');
  });

  it('moves it to the left in a right-to-left language', () => {
    expect(pillTransform(1, true)).toBe('translateX(-100%)');
  });
});

describe('tabKeyTarget', () => {
  it('steps with the arrows and wraps round', () => {
    expect(tabKeyTarget('ArrowRight', 0, 2)).toBe(1);
    expect(tabKeyTarget('ArrowRight', 1, 2)).toBe(0);
    expect(tabKeyTarget('ArrowLeft', 0, 2)).toBe(1);
  });

  it('mirrors the arrows right to left', () => {
    expect(tabKeyTarget('ArrowLeft', 0, 2, true)).toBe(1);
    expect(tabKeyTarget('ArrowRight', 1, 2, true)).toBe(0);
  });

  it('goes to the ends with Home and End', () => {
    expect(tabKeyTarget('Home', 2, 3)).toBe(0);
    expect(tabKeyTarget('End', 0, 3)).toBe(2);
  });

  it('leaves other keys alone', () => {
    expect(tabKeyTarget('Enter', 0, 2)).toBeNull();
    expect(tabKeyTarget('ArrowRight', 0, 0)).toBeNull();
  });
});
