import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ViewerBody, type ViewerPage } from './DocumentViewer';

// The viewer a document tile opens (user, 2026-12-09): the crop screen's
// stage and controls, zoom, pan, rotate and the Front / Back switch. The
// portal renders nothing on a server, so the body is rendered in a dialog root.

const here = new URL('.', import.meta.url).pathname;
const read = (rel: string) => readFileSync(join(here, rel), 'utf8');
const noop = () => undefined;

const pages: ViewerPage[] = [
  { key: 'front', label: 'Front', src: 'data:image/png;base64,AA==', alt: 'Front of document, enlarged' },
  { key: 'back', label: 'Back', src: 'data:image/png;base64,AB==', alt: 'Back of document, enlarged' },
];
const render = (p: ViewerPage[], index = 0) =>
  renderToStaticMarkup(
    <DialogPrimitive.Root open>
      <ViewerBody pages={p} index={index} onIndexChange={noop} onClose={noop} />
    </DialogPrimitive.Root>,
  );

describe('the viewer', () => {
  const html = render(pages, 1);

  it("is titled with the side's name, beside a round glass Close as the crop screen's", () => {
    expect(html).toMatch(/<h2[^>]*>Back<\/h2>/);
    // Close at the end of the bar: the right, mirrored right to left by the row.
    expect(html.indexOf('<h2')).toBeLessThan(html.indexOf('aria-label="Close"'));
    expect(html).toMatch(/<button[^>]*aria-label="Close"[^>]*style="width:44px;height:44px/);
    expect(html).toContain('bg-[rgba(12,14,22,0.62)]');
    expect(html).toContain('margin-top:calc(env(safe-area-inset-top) + 16px)');
  });

  it('switches between the sides in the review’s tabs, on the glass', () => {
    expect(html).toMatch(/role="tablist" aria-label="Side of the document" data-side-tabs="glass"/);
    expect(html).toMatch(/<button[^>]*role="tab" aria-selected="false"[^>]*><span[^>]*>Front<\/span>/);
    expect(html).toMatch(/<button[^>]*role="tab" aria-selected="true"[^>]*><span[^>]*>Back<\/span>/);
    // The stage is the panel the tabs show, named by the side shown.
    const panel = html.match(/data-viewer-stage="true" id="([^"]+)" role="tabpanel" aria-labelledby="([^"]+)"/)!;
    expect(html).toContain(`aria-controls="${panel[1]}"`);
    expect(html).toMatch(new RegExp(`id="${panel[2]}"[^>]*role="tab" aria-selected="true"`));
  });

  it('turns the sides over as faces in the capture guide’s depth', () => {
    expect(html).toContain('perspective:900px');
    // Back shown: the front turned away, the back towards the person.
    expect(html).toMatch(/data-viewer-face="front" aria-hidden="true"[^>]*style="transform:rotateY\(180deg\);backface-visibility:hidden/);
    expect(html).toMatch(/data-viewer-face="back"[^>]*style="transform:rotateY\(0deg\);backface-visibility:hidden/);
    expect(html).toContain('transition:transform 450ms cubic-bezier(0.65, 0, 0.35, 1)');
  });

  it('has no switch and no turn with one picture', () => {
    const one = render(pages.slice(0, 1));
    expect(one).not.toContain('role="tablist"');
    expect(one).not.toContain('rotateY');
    expect(one).not.toContain('perspective');
  });

  it("offers Zoom out, Zoom in, Rotate and Fit as the crop screen's round buttons with captions", () => {
    for (const name of ['Zoom out', 'Zoom in', 'Rotate', 'Fit to screen']) {
      expect(html).toMatch(new RegExp(`<button[^>]*aria-label="${name}"[^>]*style="width:52px;height:52px`));
    }
    expect(html).toContain('>Fit</span>');
    expect(html).toContain('margin-bottom:calc(env(safe-area-inset-bottom) + 16px)');
  });

  it("draws the mobile SDKs' glyphs: minus, plus, the two-arrow refresh, collapse and cancel", () => {
    const icon = (name: string) => html.match(new RegExp(`aria-label="${name}"[^>]*>(?:(?!</button>).)*data-icon="([^"]+)"`))?.[1];
    expect(icon('Close')).toBe('X');
    expect(icon('Zoom out')).toBe('Minus');
    expect(icon('Zoom in')).toBe('Plus');
    expect(icon('Rotate')).toBe('RefreshCw');
    expect(icon('Fit to screen')).toBe('Minimize2');
  });

  it('keeps a zoomed picture on its stage: clipped between the top bar and the controls, which paint over it', () => {
    const stage = html.indexOf('data-viewer-stage');
    expect(html).toMatch(/data-viewer-stage[^>]*class="[^"]*relative min-h-0 flex-1[^"]*overflow-hidden/);
    // The picture is inside the clipped stage; the title, the tabs and Close
    // come before it, the help line and every button after it.
    expect(html.indexOf('alt="Back of document, enlarged"')).toBeGreaterThan(stage);
    expect(html.indexOf('aria-label="Close"')).toBeLessThan(stage);
    expect(html.indexOf('role="tablist"')).toBeLessThan(stage);
    for (const name of ['Zoom out', 'Zoom in', 'Rotate', 'Fit to screen']) {
      expect(html.indexOf(`aria-label="${name}"`)).toBeGreaterThan(stage);
    }
  });

  it('says Rotate only turns the view', () => {
    const id = html.match(/aria-label="Rotate" aria-describedby="([^"]+)"/)![1];
    expect(html).toContain(`<span id="${id}" class="sr-only">Turns the picture a quarter turn clockwise. The photo you send does not change.</span>`);
  });

  it('holds the zoom buttons back until the picture has loaded, without disabling them', () => {
    expect(html).toMatch(/<button[^>]*aria-disabled="true"[^>]*aria-label="Zoom in"/);
    expect(html).not.toMatch(/<button[^>]*disabled=""/);
  });

  it('shows the picture on a stage that owns every touch, described for a screen reader', () => {
    expect(html).toMatch(/data-viewer-stage[^>]*class="[^"]*touch-none/);
    expect(html).toContain('alt="Back of document, enlarged"');
    expect(html).toContain('Scroll or double-click to zoom. Drag to move around.');
  });
});

describe('the viewer source', () => {
  const viewer = read('DocumentViewer.tsx');

  it('puts the view back to fitted and upright before the card turns to the other side', () => {
    expect(viewer).toContain('if (reduceMotion || viewAtRest(v)) {');
    expect(viewer).toContain('setView(restingView(v), true);');
    expect(viewer).toContain('}, MOTION_MS);');
  });

  it('leaves the side tabs their own arrow keys', () => {
    expect(viewer).toContain('if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;');
  });

  it('is a Radix dialog over the whole screen, never inside the SDK window (2026-12-12)', () => {
    expect(viewer).toContain('<DialogPrimitive.Portal container={portalHost ?? undefined}>');
    expect(viewer).toContain("const place = 'fixed inset-0 h-dvh';");
    expect(viewer).not.toContain('useModalSurface');
    // Every portal surface sets its own colours (CLAUDE.md, shadow-DOM isolation).
    expect(viewer).toMatch(/'verification-root z-\[60\] flex flex-col text-white/);
    expect(viewer).toContain('style={themeVars}');
  });

  it('zooms with the wheel through a listener that can stop the page zooming', () => {
    expect(viewer).toContain("el.addEventListener('wheel', onWheel, { passive: false });");
  });

  it('turns and zooms with one transform, still under reduced motion', () => {
    expect(viewer).toContain('transform: current ? viewTransform(view, fit, stage, dragY) : viewTransform(FIT_VIEW, fit, stage)');
    expect(viewer).toContain("const transition = animated && !reduceMotion ?");
  });

  it('closes on a swipe down only for a finger on a fitted picture', () => {
    expect(viewer).toContain("} else if (e.pointerType !== 'mouse') {");
    expect(viewer).toContain('swipeCloses(dy, g.velocity, stage.h)');
  });

  // User, 2026-12-11: the page sat small in a big black window. Fitted, the
  // picture fills the stage (lib/document-viewer: no inset), and the stage is
  // the flexible room between the title bar and the hint, re-measured on resize.
  it('fits the picture to the whole stage, which takes the room between the bar and the controls', () => {
    expect(viewer).toContain("'relative min-h-0 flex-1 touch-none select-none overflow-hidden");
    expect(viewer).toContain('fittedSize(natural, stage)');
    expect(viewer).toContain('const ro = new ResizeObserver(measure);');
  });

  it('gives a short window’s hint room to the picture, keeping it for a screen reader', () => {
    expect(viewer).toContain('[@media(max-height:480px)]:sr-only');
    expect(viewer).toContain('[@media(max-height:480px)]:mb-4');
  });
});
