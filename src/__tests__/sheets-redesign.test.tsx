// node:fs / node:path are declared in node-builtins.d.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { SheetReasons } from '../components/SheetParts';
import { MapPin, Radar } from '../components/icons';

// Every bottom sheet drawn as the chip intro is (2026-12-02, as the mobile
// SDKs), from the shared pieces in components/SheetParts.tsx; the selects and
// the country picker keep their own style.

const SRC = join(new URL('..', import.meta.url).pathname);
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

/** The source of one function, from its declaration to the next top-level one. */
function fn(source: string, name: string): string {
  const start = source.indexOf(`function ${name}(`);
  const next = source.indexOf('\nfunction ', start + 1);
  return source.slice(start, next === -1 ? undefined : next);
}

describe('the titled sheet header', () => {
  const header = fn(read('components/ui/drawer.tsx'), 'SheetHeader');

  it('gives a titled sheet the larger heading and its line at body size in the softer text', () => {
    expect(header).toContain('font-heading text-2xl font-semibold');
    expect(header).toMatch(/<DrawerDescription className="mt-1 text-base">/);
    // Inside the sheet's body, which pads it 24px in from the edge; the close
    // is drawn in the pinned bar.
    expect(header).toContain('flex shrink-0 items-start gap-3 pb-4 pt-1');
    expect(header).toContain('<SheetCloseButton onClick={onClose} label={closeLabel} />');
  });

  it('keeps the old header for the selects and the country picker', () => {
    expect(header).toContain('if (classic)');
    expect(header).toContain('truncate font-heading text-base font-semibold leading-6');
    // Drawn in the pinned bar, beside the close.
    expect(header).toContain('createPortal(heading, bar.title)');
    expect(read('components/PickerSurface.tsx')).toContain('classicHeader = true');
    expect(read('components/PickerSurface.tsx')).toContain('<SheetHeader title={title} onClose={onClose} classic />');
    expect(read('components/CountrySummarySelect.tsx')).toMatch(/<SheetHeader title=\{label\} onClose=\{close\} classic \/>/);
    // The date picker is a titled sheet, not a select.
    expect(read('components/DateField.tsx')).toContain('classicHeader={false}');
  });
});

describe('the sheets', () => {
  it.each([
    ['components/LeaveConfirm.tsx', '<SheetHero'],
    ['steps/address/AddressBookParts.tsx', '<SheetHero'],
    ['steps/address/AddressBookParts.tsx', '<SheetCard'],
    ['steps/address/SavedAddressSheet.tsx', '<SheetNote'],
    ['steps/address/SaveAddressSheet.tsx', '<SheetTile'],
    ['steps/WrongCountrySheet.tsx', '<SheetHero'],
  ])('%s is drawn from the shared pieces (%s)', (rel, piece) => {
    expect(read(rel)).toContain(piece);
  });

  it('opens left-aligned, not centred', () => {
    expect(read('components/LeaveConfirm.tsx')).not.toContain("'text-center'");
    expect(fn(read('steps/address/AddressBookParts.tsx'), 'SheetHeading')).not.toContain('text-center');
    expect(read('steps/WrongCountrySheet.tsx')).toContain("className='flex flex-col items-start text-start'");
  });

  it('puts the soft card under the date picker and the wrong-country comparison', () => {
    expect(read('components/DateField.tsx')).toContain('rounded-2xl bg-surface-soft p-3');
    expect(read('steps/WrongCountrySheet.tsx')).toContain('rounded-2xl bg-surface-soft p-4');
  });

  it('pads the form sheets 24px and labels their sections in sentence case', () => {
    expect(read('steps/KeyPersonSheet.tsx')).toContain("'overflow-y-auto overscroll-contain px-6 pb-2 pt-1'");
    expect(read('steps/address/DetailsSheet.tsx')).toContain("'space-y-5 overflow-y-auto overscroll-contain px-6 pb-2 pt-1'");
    const heading = fn(read('steps/address/DetailsSheetFields.tsx'), 'SectionHeading');
    expect(heading).not.toContain('uppercase');
    expect(heading).toContain('text-[13px] font-semibold');
  });
});

describe('the select', () => {
  const select = read('components/UiSelect.tsx');

  it("draws its options as the country picker's: 56px, rounded, the answer filled rather than ticked", () => {
    expect(select).toContain('flex min-h-14 w-full items-center gap-3 rounded-lg');
    expect(select).toContain("o.value === value && 'bg-secondary font-medium'");
    expect(select).not.toContain('<Check ');
  });

  it("keeps the country picker's plain search row and list padding", () => {
    expect(select).toContain('flex items-center gap-2 border-b border-border px-3');
    expect(select).toContain("pickerListProps(sheet, anchor.maxHeight, 'p-1.5')");
    expect(select).not.toContain('SheetParts');
  });

  it('leaves the country picker as it was', () => {
    expect(read('components/CountrySummarySelect.tsx')).not.toContain('SheetParts');
  });
});

describe('the grouped reasons card', () => {
  const reasons = [
    { icon: MapPin, title: 'Pin it', caption: 'A minute.', stage: 'Today', done: true },
    { icon: Radar, title: 'Check-ins', caption: 'Over days.', stage: 'Then' },
  ];

  it('numbers the tiles only when asked, and reads the number first', () => {
    const plain = renderToStaticMarkup(<SheetReasons reasons={reasons} />);
    const numbered = renderToStaticMarkup(<SheetReasons reasons={reasons} numbered />);
    expect(plain).not.toContain('tabular-nums');
    expect(numbered.match(/tabular-nums/g)?.length).toBe(2);
    expect(numbered).toContain('<span class="sr-only">1. </span>');
  });

  it('shows a stage above each title, the done one in the success colour with a check', () => {
    const html = renderToStaticMarkup(<SheetReasons reasons={reasons} />);
    expect(html.indexOf('Today')).toBeLessThan(html.indexOf('Pin it'));
    expect(html).toContain('data-icon="BadgeCheck"');
    expect(html).toContain('<span class="sr-only"> (done)</span>');
    expect(html).toContain('bg-surface-soft');
  });
});
