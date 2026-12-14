import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../i18n', () => ({ useText: () => (key: string) => key }));
vi.mock('../../components/UploadedDocumentPage', () => ({ UploadedDocumentPage: () => null }));

import { DocumentDropZone } from './DocumentDropZone';
import { documentTileCapture } from '../supporting-document-tiles';

// ─── Company documents: "Take a photo" and "Upload a file" ───────────────────
//
// The company document card's single drop area is now the two tiles proof of
// address and the supporting documents have (user, 2026-12-12). RN's
// companyDocumentTiles.test.ts and Flutter's company_document_tiles_test pin
// the same.

const src = join(new URL('.', import.meta.url).pathname, '..', '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

const zone = (fileName: string | null) =>
  renderToStaticMarkup(
    <DocumentDropZone
      title="Certificate of incorporation"
      fileName={fileName}
      file={null}
      uploading={false}
      error={null}
      onPick={() => undefined}
      onTakePhoto={() => undefined}
      onRemove={() => undefined}
    />,
  );

describe('the company document card', () => {
  it('asks with no capture setting, so it gets both tiles', () => {
    expect(documentTileCapture(undefined)).toBe('both');
  });

  it('empty: Take a photo, then Upload a file, with the formats under both', () => {
    const html = zone(null);
    expect(html).toContain('proofOfAddress.action.camera');
    expect(html).toContain('proofOfAddress.action.file');
    expect(html.indexOf('proofOfAddress.action.camera')).toBeLessThan(html.indexOf('proofOfAddress.action.file'));
    expect(html).toContain('business.documents.uploadHint');
  });

  it('holding a file: no tiles, the file with Replace and Remove as before', () => {
    const html = zone('certificate.pdf');
    expect(html).not.toContain('proofOfAddress.action.camera');
    expect(html).not.toContain('proofOfAddress.action.file');
    expect(html).toContain('proofOfAddress.uploaded');
    expect(html).toContain('proofOfAddress.replace');
  });
});

describe('each tile opens its own way in', () => {
  it('Take a photo opens the SDK camera, Upload the picker, a drop the same pick', () => {
    const source = read('steps/business-documents/DocumentDropZone.tsx');
    const tiles = source.slice(source.indexOf('<PoaUploadActions'), source.indexOf('/>', source.indexOf('<PoaUploadActions')));
    expect(tiles).toContain('onCamera={onTakePhoto}');
    expect(tiles).toContain('onFile={() => fileRef.current?.click()}');
    expect(tiles).toContain('onDropFile={onPick}');
    expect(read('steps/business-documents/GroupPanel.tsx')).toContain('onTakePhoto={() => docs.camera.show(group.key)}');
  });

  it('the camera stores a photo as camera, its Upload opens the picker, and the step hides under it', () => {
    const step = read('steps/BusinessDocumentsStep.tsx');
    expect(step).toContain('onPhoto={(file) => docs.savePhoto(cameraGroup, file)}');
    expect(read('steps/business-documents/use-group-upload.ts')).toContain("uploadRef.current(group, taken, 'camera', photo.retry)");
    expect(step).toContain('onUpload={() => {');
    expect(step).toContain('filePicker.current?.click();');
    expect(step).toContain("docs.camera.open && 'hidden'");
  });
});
