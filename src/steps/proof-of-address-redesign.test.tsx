import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { PoaUploadedCard } from './PoaUploadedCard';
import { PoaUploadActions } from './PoaUploadActions';

// Proof of address redrawn in the chip intro's language (2026-12-02, as the
// mobile SDKs): the kinds as one soft grouped card with a round tile per kind
// and the radio at the row's end, the period on the name's own line; the two
// ways in as tiles side by side; the uploaded document as a soft card with
// Replace / Remove as its foot.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

describe('the document kinds', () => {
  const kinds = read('steps/PoaAcceptedDocuments.tsx');

  it("are one soft grouped card, a round tile leading each row and the radio at its end", () => {
    expect(kinds).toContain('<SheetCard role="radiogroup"');
    expect(kinds).toContain('<SheetTile icon={POA_TYPE_ICONS[kind]} />');
    // The radio comes after the name: at the row's end.
    expect(kinds.indexOf('<SheetRadio on={checked} />')).toBeGreaterThan(kinds.indexOf('{labelFor(kind)}'));
    expect(kinds).not.toContain('border border-border');
  });

  it("show every kind's period on the name's own line, in the brand's colour with no pill", () => {
    expect(kinds).toContain('const period = poaPeriodLabel(poaKindDays(poa, kind), t);');
    const line = kinds.slice(kinds.indexOf('flex flex-wrap items-center gap-x-2'), kinds.indexOf('{summary &&'));
    expect(line).toContain('{labelFor(kind)}');
    expect(line).toContain('<Calendar');
    expect(line).toContain('text-primary');
    expect(line).not.toContain('rounded-full bg-');
  });
});

describe('the ways in', () => {
  it('are two tiles side by side: the camera filled, the file on the soft surface', () => {
    const html = renderToStaticMarkup(
      <PoaUploadActions capture="both" uploading={false} onCamera={vi.fn()} onFile={vi.fn()} onDropFile={vi.fn()} />,
    );
    const tiles = html.match(/<button[^>]*>/g) ?? [];
    expect(tiles).toHaveLength(2);
    expect(tiles[0]).toContain('bg-primary text-primary-foreground');
    expect(tiles[1]).toContain('bg-surface-soft');
    expect(html).not.toContain('border-dashed');
    // Round 40px tiles carry the glyphs.
    expect(html.match(/h-10 w-10[^"]*rounded-full/g)).toHaveLength(2);
  });
});

describe('the uploaded document', () => {
  const html = renderToStaticMarkup(
    <PoaUploadedCard
      pickedFile={null}
      fileName="bill.pdf"
      typeLabel="Utility bill"
      country={null}
      onReplace={vi.fn()}
      onRemove={vi.fn()}
    />,
  );

  it('is a soft card naming the file under "Document uploaded"', () => {
    expect(html).toContain('bg-surface-soft');
    expect(html).not.toMatch(/class="[^"]*\bborder bg-background/);
    expect(html).toContain('bill.pdf');
    expect(html).toContain('Utility bill');
  });

  it('has Replace and Remove as its foot, split by a hairline, Remove in the error colour', () => {
    expect(html).toContain('flex divide-x divide-border border-t border-border');
    const replace = html.indexOf('Replace');
    const remove = html.lastIndexOf('Remove');
    expect(replace).toBeGreaterThan(-1);
    expect(remove).toBeGreaterThan(replace);
    expect(html).toContain('text-[var(--verification-error,#BD1B09)]');
  });
});

describe('the accepted documents sheet', () => {
  it('lists the kinds in one soft grouped card with round tinted tiles', () => {
    const sheet = read('steps/PoaAcceptedSheet.tsx');
    expect(sheet).toContain('<SheetCard as="ul">');
    expect(sheet).toContain('<SheetTile icon={POA_TYPE_ICONS[kind]} />');
    expect(sheet).not.toContain('rounded-2xl border p-3.5');
  });
});
