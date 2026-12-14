import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SampleDocument } from '../lib/sample-documents';

const listed: { samples: SampleDocument[] } = { samples: [] };
vi.mock('../hooks/useSampleDocuments', () => ({ useSampleDocuments: () => listed.samples }));
vi.mock('../i18n', () => ({ useText: () => (key: string) => key }));

import { StepFooter, StepFooterSlotContext, stepFooterPlacement } from './step-footer-slot';
import { SampleDocumentAction } from './SampleDocumentAction';

// ─── "Use a sample document" pinned above "Protected by" ─────────────────────
//
// It sat at the end of the scrolling step body, under the ready primer's
// button, so on a phone a tester had to scroll to find it; Flutter has it fixed
// above the footer (user, 2026-12-12). A step wraps it in StepFooter, which
// portals into the window's footer slot between the body and PoweredBy. RN's
// stepFooter.test.ts and Flutter's step_footer_sample_test pin the same. Only
// the sample is pinned: the step's own buttons stay in its content.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

const PASSPORT: SampleDocument = {
  id: 'sample_passport', kind: 'passport', label: 'Sample passport', mediaTypes: ['document_front'], imageUrl: 'https://api.test/p.jpg', width: 1250, height: 880,
};

describe('where a StepFooter draws', () => {
  it('in the slot inside the window, nowhere before the slot mounts, in place with no window', () => {
    expect(stepFooterPlacement(undefined)).toBe('inline');
    expect(stepFooterPlacement(null)).toBe('none');
    expect(stepFooterPlacement({} as HTMLElement)).toBe('slot');
  });

  it('draws nothing in the body while the window has not mounted its slot', () => {
    const html = renderToStaticMarkup(
      <StepFooterSlotContext.Provider value={null}>
        <p>body</p>
        <StepFooter>pinned</StepFooter>
      </StepFooterSlotContext.Provider>,
    );
    expect(html).toBe('<p>body</p>');
  });

  it('draws in place in a standalone component', () => {
    expect(renderToStaticMarkup(<StepFooter className="pt-2">pinned</StepFooter>)).toBe('<div class="pt-2">pinned</div>');
  });
});

// 2026-12-12: skipping the signature card opened "Identity slip" with no
// sample action. Not the slot: each StepFooter portals its own node, so the
// card leaving removes only its own and the next card's stays, whichever React
// commits first. The cause was that no sample was an identity slip
// (lib/sample-documents.test.ts).
describe('two cards in turn', () => {
  it('each footer owns its own node: no shared owner one card could clear for the next', () => {
    const source = read('components/step-footer-slot.tsx');
    expect(source).toContain('return createPortal(');
    expect(source).not.toMatch(/^(let|var) /m);
    expect(source).not.toMatch(/^const \w+ = new (Map|Set|WeakMap)/m);
  });
});

describe('the window', () => {
  const modal = read('components/VerificationModal.tsx');

  it('has the slot between the scrolling body and PoweredBy, outside the body', () => {
    const body = modal.indexOf("'overflow-y-auto p-6'");
    const bodyEnd = modal.indexOf('</VerificationErrorBoundary>');
    const slot = modal.indexOf('ref={setFooterSlot}');
    const poweredBy = modal.indexOf('<PoweredBy />');
    expect(body).toBeGreaterThan(0);
    expect(slot).toBeGreaterThan(bodyEnd);
    expect(poweredBy).toBeGreaterThan(slot);
  });

  it('gives the slot no padding or height of its own, so an empty one takes no room', () => {
    const slot = modal.slice(modal.indexOf('ref={setFooterSlot}'), modal.indexOf('/>', modal.indexOf('ref={setFooterSlot}')));
    expect(slot).toContain("'shrink-0'");
    expect(slot).not.toMatch(/\b(p|pt|pb|py|h|min-h)-\d/);
    // Hidden with PoweredBy under the full-screen camera; in the centred column when full screen.
    expect(slot).toContain("immersive && 'hidden'");
    expect(slot).toContain('fullscreenColumnClass(state.currentStep)');
  });

  it('hands the slot to the steps', () => {
    expect(modal).toContain('<StepFooterSlotContext.Provider value={footerSlot}>');
  });
});

describe('every step that offers a sample pins it', () => {
  /** The source just before each `<SampleDocumentAction` in a file. */
  const offers = (rel: string): string[] => {
    const source = read(rel);
    const found: string[] = [];
    for (let at = source.indexOf('<SampleDocumentAction'); at >= 0; at = source.indexOf('<SampleDocumentAction', at + 1)) {
      found.push(source.slice(Math.max(0, at - 200), at));
    }
    return found;
  };

  it.each(['steps/ProofOfAddressStep.tsx', 'steps/SupportingDocumentsStep.tsx'])('%s', (rel) => {
    const found = offers(rel);
    expect(found.length).toBeGreaterThan(0);
    for (const before of found) expect(before).toMatch(/<StepFooter>\s*$/);
  });

  it('the document step: in a StepFooter on every screen that offers it, the intro included', () => {
    const step = read('steps/DocumentCaptureStep.tsx');
    expect(step).toContain('const pinnedSampleOffer = () => <StepFooter>{sampleOffer()}</StepFooter>;');
    expect(step).toContain('{showReadyPrimer && !showFlipBanner && pinnedSampleOffer()}');
    // Called nowhere else: never dropped bare into the scrolling body.
    expect(step.match(/sampleOffer\(\)/g)).toHaveLength(1);
  });

  it('the ready primer keeps its button and the phone offer in its content (user, 2026-12-12)', () => {
    const primer = read('components/ReadyPrimer.tsx');
    expect(primer).not.toContain('StepFooter');
    expect(primer).toContain("{belowAction ? <div className=\"mt-3\">{belowAction}</div> : null}");
  });

  it('a card draws its sample only while it asks for a file', () => {
    // Not while a camera photo of it is shown saving (components/PendingPhotoCard).
    // A signature card too, drawn only or not (user, 2026-12-12).
    expect(read('steps/SupportingDocumentCard.tsx')).toContain('{!uploaded && !pendingPhoto && sampleAction}');
  });
});

describe('the pinned action', () => {
  const pinned = () =>
    renderToStaticMarkup(
      <StepFooter>
        <SampleDocumentAction input={{ type: 'document_front', passport: true }} onPick={() => undefined} className="pt-2" />
      </StepFooter>,
    );

  it('is not there outside Sandbox, and leaves no band behind', () => {
    listed.samples = [];
    expect(pinned()).toBe('<div></div>');
  });

  it('is there in Sandbox, with its flask and words, as a secondary action', () => {
    listed.samples = [PASSPORT];
    const html = pinned();
    expect(html).toContain('uploadDocument.sample.use');
    expect(html).toContain('pt-2');
    expect(html).not.toContain('bg-primary text-primary-foreground');
  });

  it('keeps its per-row spinner and cancels a pick on close', () => {
    const action = read('components/SampleDocumentAction.tsx');
    expect(action).toContain('trailing={picking === sample.id ?');
    expect(action).toContain('pick.current?.abort();');
  });
});
