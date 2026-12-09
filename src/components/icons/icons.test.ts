import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArrowDataTransferHorizontalIcon, ArrowRightIcon, RefreshIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { describe, expect, it } from 'vitest';
import { ArrowRight, RefreshCw, SwapHorizontal } from './index';

// ─── One icon set, one identity ──────────────────────────────────────────────
//
// The SDK draws Hugeicons Stroke Rounded, the same set and the same 1.6 weight
// as the dashboard, through the single boundary in ./app-icon. A stray
// `from 'lucide-react'` would still compile, still render, and still look
// almost right — a second icon language inside one modal, at a different stroke
// weight, which nobody notices in review and everybody notices on screen.
//
// So the guard is on the IMPORT, not the appearance: lucide is no longer a
// dependency, and this is what keeps it from coming back through a copied line.

const SRC = new URL('../..', import.meta.url).pathname;

function sources(): string[] {
  return readdirSync(SRC, { recursive: true })
    .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts') && !f.endsWith('.test.tsx'))
    .map((f) => join(SRC, f));
}

describe('icons come from one set', () => {
  it('scans real source files', () => {
    // An empty scan would pass everything silently, which is the bug the guard
    // exists to catch.
    expect(sources().length).toBeGreaterThan(100);
  });

  it('imports no icon from lucide-react', () => {
    const offenders = sources().filter((f) => /from\s*['"]lucide-react['"]/.test(readFileSync(f, 'utf8')));
    expect(offenders.map((f) => f.slice(SRC.length))).toEqual([]);
  });

  it('reaches Hugeicons only through the app-icon boundary', () => {
    const boundary = join(SRC, 'components/icons/');
    const offenders = sources().filter(
      (f) => !f.startsWith(boundary) && /from\s*['"]@hugeicons\//.test(readFileSync(f, 'utf8')),
    );
    expect(offenders.map((f) => f.slice(SRC.length))).toEqual([]);
  });
});

describe('SwapHorizontal', () => {
  // The wrong-country sheet's comparison trades one country for the other
  // (2026-12-01): two arrows passing, not one arrow pointing on.
  const paths = (svg: string) => [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
  const huge = (icon: typeof ArrowRightIcon) => renderToStaticMarkup(createElement(HugeiconsIcon, { icon }));

  it('draws Hugeicons ArrowDataTransferHorizontalIcon through the app-icon boundary', () => {
    const svg = renderToStaticMarkup(createElement(SwapHorizontal));
    expect(svg).toContain('data-icon="SwapHorizontal"');
    expect(svg).toContain('stroke-width="1.6"');
    expect(paths(svg).length).toBeGreaterThan(0);
    expect(paths(svg)).toEqual(paths(huge(ArrowDataTransferHorizontalIcon)));
  });

  it('is not the plain arrow it replaced', () => {
    const arrow = renderToStaticMarkup(createElement(ArrowRight));
    expect(paths(renderToStaticMarkup(createElement(SwapHorizontal)))).not.toEqual(paths(arrow));
    expect(paths(arrow)).toEqual(paths(huge(ArrowRightIcon)));
  });
});

describe('RefreshCw', () => {
  // Rotate and Retake draw the glyph the mobile SDKs draw (user, 2026-12-09:
  // "the icons used on all 3 SDKs should be the same"): Hugeicons
  // RefreshCwIcon, two arrows round a circle, not the one-arrow RefreshIcon.
  const paths = (svg: string) => [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
  const svg = renderToStaticMarkup(createElement(RefreshCw));

  it('is Hugeicons RefreshCwIcon at the set weight', () => {
    expect(svg).toContain('data-icon="RefreshCw"');
    expect(svg).toContain('stroke-width="1.6"');
    expect(paths(svg)).toHaveLength(3);
    expect(paths(svg)[0]).toMatch(/^M3\.04712 13C3\.01082 12\.6717/);
    expect(paths(svg)[1]).toBe('M15.9922 7H16.9922C18.4064 7 19.1135 7 19.5528 6.56066C19.9922 6.12132 19.9922 5.41421 19.9922 4V3');
  });

  it('is not the one-arrow RefreshIcon', () => {
    expect(paths(svg)).not.toEqual(paths(renderToStaticMarkup(createElement(HugeiconsIcon, { icon: RefreshIcon }))));
  });
});
