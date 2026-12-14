import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SMALL_RING, THUMB_RING, TILE_RING, ringFor, ringReach, uploadedPageRing } from './document-card';

// ─── The uploaded page's ring, as React Native draws it ──────────────────────
//
// User, 2026-12-12: "RN has this document cut borders on it, add it to react
// and flutter". React Native's DocumentTile draws the selfie's ring in four
// parts round every photo, sized by ringFor(width) (lib/documentTile.ts); the
// uploaded document's page is an 88 wide tile, so it gets the small ring. The
// numbers here are read against React Native's own file so they cannot drift.
// Flutter's uploaded_page_ring_test pins the same.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');
const rn = readFileSync(join(src, '..', '..', 'sdk-react-native', 'src', 'lib', 'documentTile.ts'), 'utf8');

/** React Native's ring constant `name`, as written there. */
function rnRing(name: string): { line: number; gap: number; partGap: number } {
  const m = rn.match(new RegExp(`export const ${name}: TileRing = \\{ line: ([\\d.]+), gap: ([\\d.]+), partGap: ([\\d.]+) \\};`));
  if (!m) throw new Error(`${name} not found in React Native's documentTile.ts`);
  return { line: Number(m[1]), gap: Number(m[2]), partGap: Number(m[3]) };
}

describe('the ring at every size, as React Native', () => {
  it('the small and thumbnail rings are React Native\'s, four parts each', () => {
    expect({ line: SMALL_RING.line, gap: SMALL_RING.gap, partGap: SMALL_RING.partGap }).toEqual(rnRing('SMALL_RING'));
    expect({ line: THUMB_RING.line, gap: THUMB_RING.gap, partGap: THUMB_RING.partGap }).toEqual(rnRing('THUMB_RING'));
    expect(SMALL_RING.parts).toBe(4);
    expect(THUMB_RING.parts).toBe(4);
    // The full size keeps its line and gap (its parts gap is the window's).
    const tile = rnRing('TILE_RING');
    expect({ line: TILE_RING.line, gap: TILE_RING.gap }).toEqual({ line: tile.line, gap: tile.gap });
  });

  it('chooses the ring by width at React Native\'s breakpoints', () => {
    expect(rn).toContain('if (width < 72) return THUMB_RING;');
    expect(rn).toContain('if (width < 160) return SMALL_RING;');
    expect(ringFor(48)).toBe(THUMB_RING);
    expect(ringFor(71)).toBe(THUMB_RING);
    expect(ringFor(72)).toBe(SMALL_RING);
    expect(ringFor(88)).toBe(SMALL_RING);
    expect(ringFor(159)).toBe(SMALL_RING);
    expect(ringFor(160)).toBe(TILE_RING);
    expect(ringReach(SMALL_RING)).toBe(5);
  });
});

describe('the uploaded page', () => {
  const g = uploadedPageRing(88, 88 / 114);

  it('is an 88 wide tile with the small ring round a card of the page\'s shape', () => {
    expect(g.ring).toBe(SMALL_RING);
    expect(g.reach).toBe(5);
    expect(g.card.width).toBe(78);
    expect(g.card.height).toBeCloseTo(78 * 114 / 88);
    expect(g.box.width).toBe(88);
    expect(g.box.height).toBeCloseTo(g.card.height + 10);
    // The workflow's own corner, as React Native's soft card.
    expect(g.radius).toBe(12);
    expect(uploadedPageRing(88, 88 / 114, 4).radius).toBe(4);
  });

  it('is cut into four parts, a gap at the middle of every side', () => {
    expect(g.path).not.toBeNull();
    expect(g.path!.d.startsWith('M44 1 ')).toBe(true);
    const [dash, gap] = g.path!.dasharray.split(' ').map(Number);
    expect(gap).toBe(SMALL_RING.partGap);
    expect(g.path!.dashoffset).toBe(-SMALL_RING.partGap / 2);
    expect(dash).toBeGreaterThan(0);
  });

  it('a photo draws it in the muted ink, the tick on the box\'s corner; a PDF is the tilted page with none', () => {
    const page = read('components/UploadedDocumentPage.tsx');
    expect(page).toContain('uploadedPageRing(UPLOADED_PAGE_WIDTH, UPLOADED_PAGE_WIDTH / UPLOADED_PAGE_HEIGHT, cap)');
    expect(page).toContain('data-uploaded-page-ring');
    expect(page).toContain('text-foreground/25');
    expect(page).toContain('strokeWidth={g.ring.line}');
    // The tick sits on the ring box's corner, as React Native's PageTick.
    expect(page).toContain('absolute -bottom-2 -end-2');
    const photo = page.slice(page.indexOf('function PhotoPage'));
    expect(photo).toContain('{badge}');
  });
});
