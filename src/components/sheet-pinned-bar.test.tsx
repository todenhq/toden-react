import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { SheetBar, SheetCloseButton, sheetBarMotion, sheetTitleCollapsed, SHEET_BAR_FADE_MS } from './ui/drawer';

// The universal sheet header (all SDKs, user 2026-12-12): the iOS large-title
// sheet. The handle and the close sit in a pinned bar; the hero, the large
// title and its line scroll under it; once the title has gone under the bar a
// compact title fades into the bar and a hairline shows. Pinned on the bar as
// drawn and on the source (a portal does not render on the server).

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

const bar = (collapsed: boolean, reducedMotion = false, direction: 'bottom' | 'right' = 'bottom') =>
  renderToStaticMarkup(<SheetBar direction={direction} collapsed={collapsed} compactTitle="Test IDs" reducedMotion={reducedMotion} />);

/** The inline style of the element carrying a data marker. */
const styleOf = (html: string, marker: string) => html.match(new RegExp(`${marker}=""[^>]*style="([^"]*)"`))?.[1] ?? '';

describe('the close button stays in the pinned bar', () => {
  const drawer = read('components/ui/drawer.tsx');

  it('draws the bar above the sheet content, outside any scrolling body', () => {
    expect(drawer).toContain('<PinnedSheetBar direction={direction}>{children}</PinnedSheetBar>');
    // The bar is a sibling before the children, not inside them.
    expect(drawer).toMatch(/<SheetBar[\s\S]*?\/>\s*\{children\}\s*<\/SheetBarContext.Provider>/);
    expect(bar(false)).toContain('data-sheet-bar-close=""');
  });

  it('portals the close into the bar inside a sheet, and the classic title too', () => {
    expect(drawer).toContain('return bar ? createPortal(button, bar.close) : button;');
    expect(drawer).toContain('createPortal(heading, bar.title)');
    // The slots are moved into the bar before passive effects, so the close
    // is in place when the dialog moves focus.
    expect(drawer).toContain('React.useLayoutEffect');
  });

  it('keeps the close where it is written when a body renders on its own', () => {
    const html = renderToStaticMarkup(<SheetCloseButton onClick={vi.fn()} label="Close" />);
    expect(html).toContain('data-sheet-close=""');
    expect(html).toContain('-me-3 -mt-[13px]');
  });

  it('draws the handle on a bottom sheet only', () => {
    expect(bar(false)).toContain('width:36px;height:5px');
    expect(bar(false, false, 'right')).not.toContain('width:36px;height:5px');
  });
});

describe('the classic title in the bar', () => {
  // User, 2026-12-12: the language sheet's title sat flush with the sheet's
  // edge. The bar's places were utilities the compiled stylesheet did not
  // carry yet; they are inline now, so no sheet can lose its padding.
  it('starts 20 in from the sheet edge, clear of the close at the end', () => {
    expect(styleOf(bar(false), 'data-sheet-bar-title')).toContain('inset-inline-start:20px');
    expect(styleOf(bar(false), 'data-sheet-bar-title')).toContain('inset-inline-end:56px');
    expect(styleOf(bar(false), 'data-sheet-bar-close')).toContain('inset-inline-end:12px;top:12px');
  });

  it('keeps the bar free of positioning utilities', () => {
    const sheetBar = read('components/ui/drawer.tsx').split('export function SheetBar(')[1]!.split('\n}\n')[0]!;
    expect(sheetBar).not.toMatch(/className="[^"]*\b(start|end|top|inset-x)-\d/);
  });

  it.each(['components/CountrySummarySelect.tsx', 'components/PickerSurface.tsx'])('%s keeps its classic header', (rel) => {
    expect(read(rel)).toMatch(/<SheetHeader title=\{\w+\} onClose=\{\w+\} classic \/>/);
  });
});

describe('the language sheet', () => {
  const menu = read('components/LanguageMenu.tsx');

  it('opens with the house hero: the globe in its rings and the large title', () => {
    expect(menu).toContain('<SheetHero icon={Globe} />');
    expect(menu).toMatch(/<DrawerTitle className="mt-4 font-heading text-2xl font-semibold text-foreground">\s*\{t\('welcome\.language\.title'\)\}/);
    expect(menu).not.toContain('classic />');
  });

  it('keeps the close in the pinned bar and scrolls the hero, title, search and list in one body', () => {
    expect(menu).toContain("<SheetCloseButton onClick={close} label={t('welcome.language.close')} />");
    const body = menu.indexOf('data-language-sheet=""');
    expect(menu.indexOf('<SheetHero', body)).toBeGreaterThan(body);
    expect(menu.indexOf('{search}', body)).toBeGreaterThan(menu.indexOf('<SheetHero', body));
  });

  it('pins the search under the bar once it reaches the top', () => {
    expect(menu).toMatch(/data-language-search="" className="sticky z-10 bg-background" style=\{\{ top: 0 \}\}/);
  });

  it('pads the search and the title alike, 24 from the edge', () => {
    expect(menu).toContain('border-b border-border px-6');
    expect(menu).toContain('<div className="px-6 pb-4 pt-1">');
  });
});

describe('the compact title', () => {
  it('is hidden at the top and shown once the large title is under the bar', () => {
    expect(sheetTitleCollapsed(140, 52)).toBe(false);
    expect(sheetTitleCollapsed(53, 52)).toBe(false);
    expect(sheetTitleCollapsed(52, 52)).toBe(true);
    expect(sheetTitleCollapsed(-20, 52)).toBe(true);
    expect(styleOf(bar(false), 'data-sheet-compact-title')).toContain('opacity:0');
    expect(styleOf(bar(true), 'data-sheet-compact-title')).toContain('opacity:1');
  });

  it('slides up as it fades in', () => {
    expect(sheetBarMotion(false, false).title.transform).toBe('translateY(6px)');
    expect(sheetBarMotion(true, false).title.transform).toBe('translateY(0)');
    expect(sheetBarMotion(true, false).title.transition).toContain(`opacity ${SHEET_BAR_FADE_MS}ms`);
  });

  it('is hidden from screen readers: the dialog keeps its real title as its name', () => {
    expect(bar(true)).toMatch(/aria-hidden="true" data-sheet-compact-title=""/);
  });

  it('collapses on the large title, never on a classic title drawn in the bar', () => {
    const drawer = read('components/ui/drawer.tsx');
    expect(drawer).toContain("content.querySelector<HTMLElement>('[data-sheet-title]')");
    expect(drawer).toContain("content.getAttribute('aria-labelledby')");
    expect(drawer).toContain('title && !bar.contains(title) ? title : null');
    expect(read('components/SheetParts.tsx')).toContain('data-sheet-title=""');
  });
});

describe('the hairline', () => {
  it('shows only when collapsed', () => {
    expect(styleOf(bar(false), 'data-sheet-hairline')).toContain('opacity:0');
    expect(styleOf(bar(true), 'data-sheet-hairline')).toContain('opacity:1');
  });
});

describe('reduced motion', () => {
  it('swaps the compact title and the hairline at once', () => {
    expect(sheetBarMotion(true, true).title.transition).toBe('none');
    expect(sheetBarMotion(true, true).hairline.transition).toBe('none');
    expect(styleOf(bar(true, true), 'data-sheet-compact-title')).toContain('transition:none');
    expect(styleOf(bar(true, false), 'data-sheet-compact-title')).toContain(`${SHEET_BAR_FADE_MS}ms ease-out`);
  });
});

describe('the sheets', () => {
  it.each([
    'steps/PoaAcceptedSheet.tsx',
    'steps/KeyPersonSheet.tsx',
    'steps/address/DetailsSheet.tsx',
  ])('%s puts its titled header inside its scrolling body', (rel) => {
    const source = read(rel);
    expect(source.indexOf('overflow-y-auto')).toBeGreaterThan(-1);
    expect(source.indexOf('<SheetHeader')).toBeGreaterThan(source.indexOf('overflow-y-auto'));
  });
});
