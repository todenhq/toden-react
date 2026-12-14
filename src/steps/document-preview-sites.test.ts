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

  // User, 2026-12-11: "let it look like the one from POA, even the file input
  // preview should look like that"; 2026-12-12: "the preview should look like
  // the preview from POA". One card, components/UploadedDocumentCard, round
  // one page, components/UploadedDocumentPage.
  const CARD_SITES = ['steps/PoaUploadedCard.tsx', 'steps/SupportingDocumentCard.tsx', 'steps/business-documents/DocumentDropZone.tsx'];

  it('every uploaded document is proof of address’s card, the one page inside it', () => {
    const card = read('components/UploadedDocumentCard.tsx');
    expect(card.match(/<UploadedDocumentPage/g)).toHaveLength(1);
    expect(card).toContain('<UploadedDocumentPage file={file} mediaId={mediaId} label={label} ringClassName={ringClassName} />');
    for (const rel of CARD_SITES) {
      const source = read(rel);
      expect(source.match(/<UploadedDocumentCard/g), rel).toHaveLength(1);
      // No page, thumbnail or tile of its own left behind.
      for (const old of ['<UploadedDocumentPage', 'UploadedFileThumb', 'UploadedImageTile', 'function UploadedPage', 'h-12 w-12 shrink-0 overflow-hidden']) {
        expect({ rel, old, found: source.includes(old) }).toEqual({ rel, old, found: false });
      }
    }
    // The business slot keeps its own page until it is used again.
    expect(read('steps/BusinessDocumentSlot.tsx')).toContain('<UploadedDocumentPage file={file} label={label} />');
  });

  it('the page is 88 by 114, white with a soft shadow, the green tick on its bottom-end corner', () => {
    const page = read('components/UploadedDocumentPage.tsx');
    expect(page).toContain('export const UPLOADED_PAGE_WIDTH = 88;');
    expect(page).toContain('export const UPLOADED_PAGE_HEIGHT = 114;');
    expect(page).toContain("'relative h-[114px] w-[88px] shrink-0 rounded-lg bg-white shadow-md shadow-black/10'");
    expect(page).toContain('absolute -bottom-2 -end-2');
    expect(page).toContain('bg-[var(--verification-success,#0DA211)]');
  });

  it('a photo stands straight and opens the viewer; a PDF or a lost file is the tilted page', () => {
    const page = read('components/UploadedDocumentPage.tsx');
    expect(page).toContain("(pdf || !file || !url) && '-rotate-2'");
    expect(page).toContain("aria-label={t('general.filePreview.open', { document: label })}");
    expect(page).toContain('<DocumentViewer');
    expect(page).toContain('open && <FileViewerOverlay url={url} pdf label={label}');
  });

  it('each card keeps its own words under the name, Replace and Remove as its foot', () => {
    const card = read('components/UploadedDocumentCard.tsx');
    expect(card).toContain("t('proofOfAddress.uploaded')");
    expect(card).toContain("label={t('proofOfAddress.replace')}");
    expect(card).toContain("label={t('proofOfAddress.remove')}");
    expect(card).toContain('flex divide-x divide-border border-t border-border');
    const supporting = read('steps/SupportingDocumentCard.tsx');
    expect(supporting).toContain("removeLabel={t('supportingDocuments.card.removeLabel', { document: label })}");
    expect(supporting).toContain('onReplace={choose}');
    const drop = read('steps/business-documents/DocumentDropZone.tsx');
    expect(drop).toContain("replaceLabel={t('business.documents.replaceNamed', { document: title })}");
    expect(drop).toContain("removeLabel={t('business.documents.removeNamed', { document: title })}");
    expect(drop).toContain('onReplace={() => fileRef.current?.click()}');
  });

  it('a signed supporting document keeps its signature row', () => {
    const supporting = read('steps/SupportingDocumentCard.tsx');
    expect(supporting).toContain("<SignaturePreview drawing={signed} label={t('supportingDocuments.signature.preview')} />");
    expect(supporting).toContain("t('supportingDocuments.signature.saved')");
    expect(supporting).toContain("t('supportingDocuments.signature.redo')");
    expect(supporting.indexOf('{drawn ? (')).toBeLessThan(supporting.indexOf('<UploadedDocumentCard'));
  });

  it('a PDF keeps its own preview', () => {
    const preview = read('components/UploadedFilePreview.tsx');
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

describe('opening an uploaded photo', () => {
  it('opens the document viewer, with its zoom and turn; a PDF keeps the file view (2026-12-11)', () => {
    const source = read('components/UploadedDocumentPage.tsx');
    expect(source).toContain('<DocumentViewer');
    expect(source).toContain('open && <FileViewerOverlay url={url} pdf label={label}');
  });
});
