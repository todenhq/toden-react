import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { DocumentTile } from './DocumentTile';
import { TILE_RING_REACH } from '../lib/document-card';

// The review's document card (user, 2026-12-09): drawn as the console's result
// page draws a document. Pinned on the rendered markup for what it shows and
// on the source where the wiring is a line nothing errors without.

const here = new URL('.', import.meta.url).pathname;
const read = (rel: string) => readFileSync(join(here, rel), 'utf8');
const noop = () => undefined;

describe('the document tile', () => {
  const html = renderToStaticMarkup(
    <DocumentTile src="data:image/png;base64,AA==" label="Front" viewLabel="View the front larger" alt="Front of document" aspect={1.586} onOpen={noop} />,
  );

  it('puts the side’s name above the picture as a small muted caption, not a chip over it', () => {
    expect(html).toMatch(/<figcaption[^>]*text-xs font-medium text-muted-foreground[^>]*><span[^>]*>Front<\/span>/);
    expect(html.indexOf('<figcaption')).toBeLessThan(html.indexOf('<img'));
    expect(html).not.toContain('bg-black/60');
  });

  it('is itself the button that opens the viewer, with a zoom-in cursor and a name', () => {
    expect(html).toMatch(/<button[^>]*aria-label="View the front larger"[^>]*class="[^"]*cursor-zoom-in/);
    // No separate expand button over the picture.
    expect(html.match(/<button/g)).toHaveLength(1);
  });

  it("fills the document's own shape with the photo", () => {
    expect(html).toContain('aspect-ratio:1.586');
    expect(html).toMatch(/<img[^>]*alt="Front of document"[^>]*class="[^"]*object-cover/);
  });

  it("starts with a real card's corners, never rounder than the workflow's", () => {
    expect(html).toContain('border-radius:min(3.7%, var(--verification-radius-xl, 12px)) / min(');
  });

  it('stands inside the ring’s reach, so the fine ring has room round it', () => {
    expect(html).toContain(`padding:${TILE_RING_REACH}px`);
    expect(html).toContain('text-foreground/25');
  });

  it('carries the light sweep, hidden until it plays', () => {
    expect(html).toMatch(/data-document-tile-sweep[^>]*class="[^"]*opacity-0/);
  });

  it('caps a picked photo by height, its width following its shape', () => {
    const page = renderToStaticMarkup(
      <DocumentTile src="x" label="Utility bill" viewLabel="v" alt="a" aspect={0.75} corners="soft" maxHeight={280} onOpen={noop} />,
    );
    expect(page).toContain(`max-width:calc(280px * 0.75 + ${TILE_RING_REACH * 2}px)`);
  });
});

describe('a two-sided document', () => {
  const faces = [
    { key: 'front', src: 'data:image/png;base64,AA==', alt: 'Front of document', viewLabel: 'View the front larger' },
    { key: 'back', src: 'data:image/png;base64,AB==', alt: 'Back of document', viewLabel: 'View the back larger' },
  ];
  const card = (shown: number) =>
    renderToStaticMarkup(
      <DocumentTile faces={faces} shown={shown} header={<div data-tabs="" />} aspect={1.586} onOpen={noop} />,
    );

  it('is one card with both sides as its faces, the back half a turn on, in the capture guide’s depth', () => {
    const front = card(0);
    expect(front.match(/<button/g)).toHaveLength(1);
    expect(front).toContain('perspective:900px');
    expect(front).toMatch(/data-document-tile-face="front" data-shown="true"[^>]*style="[^"]*transform:rotateY\(0deg\);backface-visibility:hidden/);
    expect(front).toMatch(/data-document-tile-face="back"[^>]*style="[^"]*transform:rotateY\(180deg\)/);
    const back = card(1);
    expect(back).toMatch(/data-document-tile-face="front"[^>]*style="[^"]*transform:rotateY\(180deg\)/);
    expect(back).toMatch(/data-document-tile-face="back" data-shown="true"[^>]*style="[^"]*transform:rotateY\(360deg\)/);
  });

  it('lets a sideways flick turn it while up and down still scroll the page', () => {
    const html = renderToStaticMarkup(
      <DocumentTile faces={faces} shown={0} onFlick={noop} header={<div />} aspect={1.586} onOpen={noop} />,
    );
    expect(html).toContain('touch-action:pan-y');
    expect(card(0)).not.toContain('touch-action');
  });

  it('names the side shown, and hides the other from a screen reader', () => {
    const html = card(1);
    expect(html).toMatch(/<button[^>]*aria-label="View the back larger"/);
    expect(html).toContain('alt="Back of document"');
    expect(html).toMatch(/<img[^>]*alt=""[^>]*aria-hidden="true"/);
  });

  it('stands its header (the tabs) where the caption was', () => {
    const html = card(0);
    expect(html).toContain('data-tabs=""');
    expect(html).not.toContain('<figcaption');
    expect(html.indexOf('data-tabs')).toBeLessThan(html.indexOf('<button'));
  });

  it('keeps one picture flat: no depth, no turn', () => {
    const one = renderToStaticMarkup(<DocumentTile src="x" label="Front" viewLabel="v" alt="a" onOpen={noop} />);
    expect(one).not.toContain('perspective');
    expect(one).not.toContain('rotateY');
  });
});

describe('the document tile source', () => {
  const tile = read('DocumentTile.tsx');

  it('turns half a turn the way asked (a flick the finger’s), else a tab’s way', () => {
    expect(tile).toContain('const way = props.turnWay ?? tabTurnWay(card.shown, shown);');
    expect(tile).toContain('setCard({ shown, angle: card.angle + way * 180 });');
  });

  it('turns on a flick and never opens the viewer from a drag', () => {
    expect(tile).toContain('const way = flickWay(e.clientX - p.x, e.clientY - p.y, e.timeStamp - p.t);');
    expect(tile).toContain("if (way) onFlick(way, getComputedStyle(e.currentTarget).direction === 'rtl');");
    expect(tile).toContain('swallowClick.current = true;');
  });

  it('plays the sweep once, and not at all under reduced motion', () => {
    expect(tile).toContain('if (!el || reduceMotion || typeof el.animate !== \'function\') return;');
    expect(tile).toContain('return () => run.cancel();');
  });

  it("measures the ring and caps the corner at the theme's own radius", () => {
    expect(tile).toContain("parseCornerCap(getComputedStyle(el).getPropertyValue('--verification-radius-xl'))");
    expect(tile).toContain('tileRing(box.w, box.h, box.radius)');
  });
});
