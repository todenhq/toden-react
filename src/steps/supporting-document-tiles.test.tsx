import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../i18n', () => ({ useText: () => (key: string) => key }));

import { SupportingDocumentCard } from './SupportingDocumentCard';
import { supportingTileCapture } from './supporting-document-tiles';

// ─── "Take a photo" and "Upload", side by side ───────────────────────────────
//
// The open supporting document's single "Upload identity slip" tile is now
// proof of address's two tiles (user, 2026-12-12: "divide this into 2, one
// side should say take a photo, the other one should say upload"). RN's
// supportingDocumentTiles.test.ts and Flutter's supporting_document_tiles_test
// pin the same.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

const card = (capture: 'upload' | 'draw' | 'draw_or_upload' | 'camera' | 'file', fileName: string | null = null) =>
  renderToStaticMarkup(
    <SupportingDocumentCard
      position={1}
      total={2}
      label="Identity slip"
      description={null}
      required
      reads={[]}
      fileName={fileName}
      file={null}
      uploading={false}
      error={null}
      onPick={() => undefined}
      onRemove={() => undefined}
      capture={capture}
      drawn={false}
      onSign={() => undefined}
      onTakePhoto={() => undefined}
    />,
  );

describe('which tiles a document gets', () => {
  it('both for a file or a photo, and for the upload half of a signature', () => {
    expect(supportingTileCapture('upload')).toBe('both');
    expect(supportingTileCapture('draw_or_upload')).toBe('both');
  });

  it('the camera alone for a photo taken now, the upload alone for a file only', () => {
    expect(supportingTileCapture('camera')).toBe('camera');
    expect(supportingTileCapture('file')).toBe('file');
  });
});

describe('the empty card', () => {
  it('shows Take a photo and Upload side by side, with the formats under both', () => {
    const html = card('upload');
    expect(html).toContain('proofOfAddress.action.camera');
    expect(html).toContain('proofOfAddress.action.file');
    expect(html).toContain('supportingDocuments.card.uploadHint');
    // The single tile is gone.
    expect(html).not.toContain('supportingDocuments.card.upload<');
    expect(html.indexOf('proofOfAddress.action.camera')).toBeLessThan(html.indexOf('proofOfAddress.action.file'));
  });

  it('shows Upload alone, full width, for a file-only document', () => {
    const html = card('file');
    expect(html).toContain('proofOfAddress.action.file');
    expect(html).not.toContain('proofOfAddress.action.camera');
  });

  it('shows Take a photo alone for a camera document', () => {
    const html = card('camera');
    expect(html).toContain('proofOfAddress.action.camera');
    expect(html).not.toContain('proofOfAddress.action.file');
  });

  it('leaves a signature to its pad', () => {
    const html = card('draw');
    expect(html).not.toContain('proofOfAddress.action.camera');
    expect(html).not.toContain('proofOfAddress.action.file');
  });
});

// 2026-12-12: "the preview should look like the preview from POA".
describe('the uploaded card', () => {
  it('is proof of address\'s card: the page, Document uploaded, the name, Replace and Remove', () => {
    const html = card('upload', 'identity-slip.jpg');
    expect(html).toContain('proofOfAddress.uploaded');
    expect(html).toContain('identity-slip.jpg');
    expect(html).toContain('proofOfAddress.replace');
    expect(html).toContain('proofOfAddress.remove');
    expect(html).toContain('flex divide-x divide-border border-t border-border');
    // No tiles once it is there.
    expect(html).not.toContain('proofOfAddress.action.camera');
  });
});

describe('each tile opens its own way in', () => {
  const source = read('steps/SupportingDocumentCard.tsx');

  it('Take a photo opens the SDK camera, Upload the file picker, a drop the same pick', () => {
    const tiles = source.slice(source.indexOf('<PoaUploadActions'), source.indexOf('/>', source.indexOf('<PoaUploadActions')));
    expect(tiles).toContain('onCamera={onTakePhoto}');
    expect(tiles).toContain('onFile={() => inputRef.current?.click()}');
    expect(tiles).toContain('onDropFile={onPick}');
  });

  it('the camera keeps its Upload unless the document must be photographed now, as proof of address', () => {
    expect(read('steps/SupportingDocumentsStep.tsx')).toContain(
      "onUpload={cameraSlot.capture === 'camera' ? null : () => photoInput.current?.click()}",
    );
  });
});
