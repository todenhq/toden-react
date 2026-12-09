import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Every place a captured or uploaded document picture is previewed uses the
// one card (components/DocumentTile) and the one viewer
// (components/DocumentViewer) (user, 2026-12-09: "all other preview steps
// should use it"). The selfie keeps its own window, and a PDF its own preview.
// Pinned on the source: a site that slipped back to a bare <img> in a box
// would still render, and only look like the old screen.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

describe('document previews', () => {
  it('the ID review shows the document as one card in its shape, and opens the viewer on the side shown', () => {
    const review = read('steps/DocumentReview.tsx');
    expect(review.match(/<DocumentTile/g)).toHaveLength(2); // the review's card and the front preview's
    expect(review).toContain('aspect={aspect}');
    expect(review).toContain('onOpen={() => setViewing(shown)}');
    expect(review).toContain('<DocumentViewer');
    expect(review).not.toContain('<img');
    // Retake stays under the card, as a named control for the side shown.
    expect(review.indexOf('<DocumentTile')).toBeLessThan(review.indexOf('{actionLabel}'));
    expect(review).toContain('onClick={current.onRetake}');
  });

  it('a two-sided document is one card with a Front / Back tab, not cards stacked or side by side', () => {
    const review = read('steps/DocumentReview.tsx');
    expect(review).toContain('<SideTabs');
    expect(review).toContain('faces={faces}');
    expect(review).toContain('shown={shown}');
    // A flick on the card turns it too, the finger's way.
    expect(review).toContain('onFlick={isTwoSided ? flick : undefined}');
    expect(review).toContain('turnWay={side.way}');
    expect(review).not.toContain('@md:grid-cols-2');
    expect(review).not.toContain('sides.map((side, i) => (');
  });

  it('the review opens on a side the capture check found a problem with', () => {
    const review = read('steps/DocumentReview.tsx');
    expect(review).toContain('const firstProblem = sides.findIndex((s) => problemSides?.includes(s.side));');
    expect(review).toContain('attention: problemSides?.includes(s.side)');
    const step = read('steps/DocumentCaptureStep.tsx');
    expect(step).toContain('problemSides={uploadError ? undefined : captureProblems?.map((p) => p.side)}');
  });

  it('the capture step passes the document’s shape to the review and the front preview', () => {
    const step = read('steps/DocumentCaptureStep.tsx');
    expect(step).toContain('<DocumentFrontPreview src={frontPreview!} aspect={documentAspect} />');
    expect(step).toMatch(/<DocumentReview[\s\S]*?aspect=\{documentAspect\}/);
  });

  it('proof of address, supporting and company documents show a picture as the card', () => {
    for (const rel of [
      'steps/PoaUploadedCard.tsx',
      'steps/SupportingDocumentCard.tsx',
      'steps/BusinessDocumentSlot.tsx',
      'steps/business-documents/DocumentDropZone.tsx',
    ]) {
      expect({ rel, tile: read(rel).includes('<UploadedImageTile') }).toEqual({ rel, tile: true });
    }
  });

  it('a PDF keeps its own preview', () => {
    const preview = read('components/UploadedFilePreview.tsx');
    expect(preview).toContain('const image = isImageFile(file) ? file : null;');
    expect(preview).toContain('<iframe src={url} title={label}');
  });

  it('the entrance photo is the card, and the address review’s pictures open the viewer', () => {
    expect(read('components/AddressPhotoUpload.tsx')).toContain('<DocumentTile');
    const review = read('steps/address/AddressReviewStep.tsx');
    expect(review).toContain('<DocumentViewer');
    expect(review).toContain("onClick={() => setViewing(0)}");
  });

  it('the selfie review keeps its own window', () => {
    expect(read('steps/liveness/ReviewView.tsx')).not.toContain('DocumentTile');
  });
});
