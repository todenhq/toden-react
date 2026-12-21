import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { documentCaptureMethods } from '../lib/document-capture-methods';

// Refusing the camera was a way round a scan-only workflow: the document step
// offered the gallery on its camera-denied screen whatever the workflow said,
// and the generated-face attack of 2026-12-17 submitted its passport as a
// picture file. The gallery now follows the workflow there too.

describe('the document step when the camera is refused', () => {
  it('offers the gallery only where the workflow allows upload', () => {
    const source = readFileSync(new URL('./DocumentCaptureStep.tsx', import.meta.url).pathname, 'utf8');
    expect(source).toMatch(/const showUploadFallback = allowUpload;/);
    expect(source).not.toMatch(/showUploadFallback = [^;]*permissionDenied/);
  });

  it('reads a scan-only workflow as no upload, and every other as upload', () => {
    expect(documentCaptureMethods({ allowDocumentUpload: false }).upload).toBe(false);
    expect(documentCaptureMethods({}).upload).toBe(true);
    expect(documentCaptureMethods(null).upload).toBe(true);
  });
});
