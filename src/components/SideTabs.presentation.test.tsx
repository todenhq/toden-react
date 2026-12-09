import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { SideTabs } from './SideTabs';

// The Front / Back switch on the review and in the viewer (user, 2026-12-09):
// a tab list whose pill slides between the sides.

const here = new URL('.', import.meta.url).pathname;
const noop = () => undefined;
const tabs = [
  { key: 'front', label: 'Front' },
  { key: 'back', label: 'Back', attention: true, attentionLabel: 'Back, needs a new photo' },
];

describe('the side tabs', () => {
  const html = renderToStaticMarkup(
    <SideTabs tabs={tabs} selected={1} onSelect={noop} label="Side of the document" panelId="panel" idPrefix="tabs" />,
  );

  it('are a named tab list with one tab in the Tab order', () => {
    expect(html).toContain('role="tablist" aria-label="Side of the document"');
    expect(html).toMatch(/id="tabs-front" type="button" role="tab" aria-selected="false" aria-controls="panel" tabindex="-1"/);
    expect(html).toMatch(/id="tabs-back" type="button" role="tab" aria-selected="true"[^>]*aria-controls="panel" tabindex="0"/);
  });

  it('slide one pill, a tab wide, 3 in from the track, under the side chosen, on the mobile SDKs’ curve', () => {
    expect(html).toMatch(
      /data-side-tabs-pill[^>]*style="top:3px;bottom:3px;inset-inline-start:3px;width:calc\(\(100% - 6px\) \/ 2\);border-radius:max\(0px, calc\(var\(--verification-radius-xl, 0.75rem\) - 3px\)\);box-shadow:0 1px 3px rgba\(0,0,0,0.08\);transform:translateX\(100%\);transition:transform 280ms cubic-bezier\(0.23, 1, 0.32, 1\)/,
    );
    expect(html).toMatch(/role="tablist"[^>]*style="[^"]*padding:3px/);
  });

  it('change the labels’ colour with the slide rather than at once', () => {
    expect(html).toContain('style="transition:color 280ms cubic-bezier(0.23, 1, 0.32, 1)"');
  });

  // The React Native SDK's SegmentedTabs, value for value (user, 2026-12-09).
  it('on the page: the muted track at the workflow’s corner, the pill white or the border colour, strong and muted words', () => {
    expect(html).toContain('rounded-xl bg-muted');
    expect(html).toMatch(/data-side-tabs-pill[^>]*class="[^"]*bg-background dark:bg-border/);
    expect(html).toMatch(/id="tabs-back"[^>]*class="[^"]*h-9 rounded-lg[^"]*text-foreground/);
    expect(html).toMatch(/id="tabs-front"[^>]*class="[^"]*h-9 rounded-lg[^"]*text-muted-foreground/);
    expect(html).toContain('min-w-[88px]');
    expect(html).toContain('text-sm font-semibold');
  });

  it('over the viewer: the round dark glass, a white pill, black words on it and white off it', () => {
    const glass = renderToStaticMarkup(<SideTabs tabs={tabs} selected={0} onSelect={noop} label="Sides" tone="glass" />);
    expect(glass).toContain('rounded-full border border-[rgba(255,255,255,0.14)] bg-[rgba(12,14,22,0.62)]');
    expect(glass).toMatch(/data-side-tabs-pill[^>]*class="[^"]*rounded-full bg-white/);
    expect(glass).not.toMatch(/data-side-tabs-pill[^>]*box-shadow/);
    expect(glass).toMatch(/role="tab" aria-selected="true"[^>]*class="[^"]*h-11 rounded-full[^"]*text-black"/);
    expect(glass).toMatch(/role="tab" aria-selected="false"[^>]*class="[^"]*h-11 rounded-full[^"]*text-white"/);
  });

  it('mark a side that needs a new photo with a dot, its tab named for a screen reader', () => {
    expect(html).toMatch(/aria-label="Back, needs a new photo"[^>]*><span[^>]*>Back<\/span><span aria-hidden="true" data-side-tabs-attention/);
    expect(html.match(/data-side-tabs-attention/g)).toHaveLength(1);
    // A tab without the dot keeps its own words as its name.
    expect(html).toMatch(/id="tabs-front"(?![^>]*aria-label)[^>]*>/);
  });
});

describe('the side tabs source', () => {
  const source = readFileSync(join(here, 'SideTabs.tsx'), 'utf8');

  it('move with the arrows as laid out, and keep the focus on the tab chosen', () => {
    expect(source).toContain('const next = tabKeyTarget(e.key, selected, tabs.length, rtl);');
    expect(source).toContain('tabRefs.current[next]?.focus();');
    expect(source).toContain("setRtl(getComputedStyle(el).direction === 'rtl')");
  });

  it('move the pill at once under reduced motion, the colours still fading', () => {
    expect(source).toContain("transition: reduceMotion ? 'none' : `transform ${SIDE_TABS_MS}ms ${SIDE_TABS_EASE}`");
    expect(source).toContain("const colourChange = reduceMotion ? 'color 150ms ease'");
  });
});
