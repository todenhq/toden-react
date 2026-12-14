import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SheetCard, SheetRow } from './SheetParts';

// A sheet's grouped list runs to the sheet's edges (user, 2026-12-11): the
// body's side padding is not applied twice. The card bleeds over the body's
// padding with square sides, and its rows take that padding instead.

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url).pathname, 'utf8');

describe('a grouped list in a sheet', () => {
  it('marks the card and its rows so a sheet body can bleed them', () => {
    const html = renderToStaticMarkup(
      <SheetCard role="list">
        <SheetRow title="Back camera" />
        <SheetRow title="Front camera" onClick={() => {}} />
      </SheetCard>,
    );
    expect(html).toContain('data-sheet-card=""');
    expect(html.match(/data-sheet-row=""/g)).toHaveLength(2);
  });

  it('runs the card to the sheet edges, square, with the body padding on its rows', () => {
    const css = read('globals.css');
    expect(css).toMatch(/\[data-sheet-body\] \{ --sheet-pad: 1\.5rem; \}/);
    expect(css).toMatch(/\[data-sheet-body\] \[data-sheet-card\] \{\s*margin-inline: calc\(var\(--sheet-pad\) \* -1\);\s*border-radius: 0;/);
    expect(css).toMatch(/\[data-sheet-body\] \[data-sheet-card\] \[data-sheet-row\] \{ padding-inline: var\(--sheet-pad\); \}/);
  });

  it('is on every sheet body that holds a grouped card', () => {
    for (const path of ['components/viewfinder/CameraChooser.tsx', 'steps/PoaAcceptedSheet.tsx', 'steps/address/AddressBookParts.tsx', 'components/WindowDialog.tsx']) {
      expect(read(path), path).toContain('data-sheet-body=""');
    }
  });
});

describe('a question on a computer', () => {
  it('is the window\'s own draggable bottom sheet, not a dialog', () => {
    const dialog = read('components/WindowDialog.tsx');
    expect(dialog).toContain('<Drawer open={open} onOpenChange={onOpenChange}');
    expect(dialog).not.toContain('@radix-ui/react-dialog');
    expect(dialog).toContain('data-sheet-body=""');
    const drawer = read('components/ui/drawer.tsx');
    expect(drawer).toContain("const inWindow = direction === 'bottom' && desktop && surface !== null;");
    expect(drawer).toContain('container={(inWindow ? surface : portalHost) ?? undefined}');
    expect(drawer).toContain("'absolute inset-x-0 bottom-0 max-h-[85%] overflow-hidden rounded-b-[inherit]");
  });

  it('includes the address book: no centred dialog left', () => {
    const book = read('steps/address/AddressBookParts.tsx');
    expect(book).not.toContain('AddressBookDialog');
    expect(book).toContain('<DialogShape.Provider value={desktop}>');
  });
});
