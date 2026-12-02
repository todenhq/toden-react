import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Supporting documents drawn as the chip intro is (2026-12-02, as the mobile
// SDKs): a soft card with no border, its place and its check on a round tile,
// a sentence-case "reads" label with tinted chips, and an upload slot with no
// dashed outline.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

describe('a supporting document', () => {
  const card = read('steps/SupportingDocumentCard.tsx');

  it('is a soft card with no border, its state on its round tile', () => {
    expect(card).toContain('className="overflow-hidden rounded-2xl bg-surface-soft transition-colors"');
    expect(card).not.toContain('border-primary/40');
    expect(card).toContain("<SheetTile icon={uploaded ? BadgeCheck : FileText} tone={uploaded ? 'success' : 'primary'}>");
    expect(card).toContain('{!uploaded && total > 1 ? <TileBadge n={position} /> : null}');
  });

  it('names what it reads in sentence case, on tinted chips', () => {
    expect(card).not.toContain('uppercase');
    expect(card).toContain('rounded-full bg-primary/10 px-2.5 py-1');
  });

  it('asks for the file on the page colour with a round tinted tile, not a dashed outline', () => {
    expect(card).not.toContain('border-dashed');
    expect(card).toContain('rounded-full bg-primary/[0.14] text-primary');
  });
});

describe('the upload slots', () => {
  it('have no dashed outline', () => {
    expect(read('steps/BusinessDocumentSlot.tsx')).not.toContain('border-dashed');
    expect(read('steps/business-documents/DocumentDropZone.tsx')).not.toContain('border-dashed');
    expect(read('steps/BusinessDocumentSlot.tsx')).toContain('bg-surface-soft');
  });
});
