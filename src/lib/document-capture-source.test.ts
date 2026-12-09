import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  captureSourceOf,
  captureUploadOptions,
  rememberCaptureSource,
  resetCaptureSources,
} from './document-capture-source';
import { uploadAddressPhoto } from '../steps/address-helpers';

// Every document upload says whether the SDK's own camera took it or the
// person picked a file: the ID's sides, proof of address, supporting and
// company documents, and the address photo.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

afterEach(() => resetCaptureSources());

describe('an ID photo keeps how it was captured', () => {
  it('a scanned side uploads as camera, a picked one as upload', () => {
    rememberCaptureSource('data:image/jpeg;base64,FRONT', 'camera');
    rememberCaptureSource('data:image/jpeg;base64,BACK', 'upload');
    expect(captureUploadOptions('data:image/jpeg;base64,FRONT')).toEqual({ capture: 'camera' });
    expect(captureUploadOptions('data:image/jpeg;base64,BACK')).toEqual({ capture: 'upload' });
  });

  it('a photo with no source known uploads without one', () => {
    expect(captureUploadOptions('data:image/jpeg;base64,OTHER')).toEqual({});
  });

  it('a retake of the same photo takes the newer source', () => {
    rememberCaptureSource('data:image/jpeg;base64,SAME', 'upload');
    rememberCaptureSource('data:image/jpeg;base64,SAME', 'camera');
    expect(captureSourceOf('data:image/jpeg;base64,SAME')).toBe('camera');
  });

  it('keeps only the latest photos', () => {
    for (let i = 0; i < 40; i++) rememberCaptureSource(`photo-${i}`, 'camera');
    expect(captureSourceOf('photo-0')).toBeUndefined();
    expect(captureSourceOf('photo-39')).toBe('camera');
  });
});

describe('the ID document step', () => {
  const step = read('steps/DocumentCaptureStep.tsx');

  it('stores the scanner and shutter photos as camera and the cropped file as upload', () => {
    // Auto-capture (with and without the zoom) and the manual shutter.
    expect(step.match(/storeCapture\((captured|compressed), "camera"\)/g)).toHaveLength(3);
    const crop = step.slice(step.indexOf('const handleCropConfirm'), step.indexOf('const cancelUpload'));
    expect(crop).toContain('storeCapture(compressed, "upload")');
  });

  it('remembers the source with the photo and sends it with each side', () => {
    const store = step.slice(step.indexOf('function storeCapture'), step.indexOf('function finishFlip'));
    expect(store).toContain('rememberCaptureSource(base64, source)');
    expect(step).toContain('api.upload(frontBlob, "document_front", captureUploadOptions(frontPreview))');
    expect(step).toContain('api.upload(backBlob, "document_back", captureUploadOptions(backPreview))');
  });

  it('sends no capture with the side recordings', () => {
    expect(step).toContain('config.api.upload(blob, type))');
  });
});

describe('proof of address', () => {
  const poa = read('steps/use-poa-upload.tsx');

  it('uploads the SDK camera photo as camera', () => {
    expect(poa).toContain("onPhoto={(file) => void upload(file, 'camera')}");
  });

  it('uploads a chosen or dropped file as upload', () => {
    expect(poa).toContain("if (file) void upload(file, 'upload');");
    expect(poa).toContain("upload: (file: File) => void upload(file, 'upload')");
    expect(poa).toContain("config.api.upload(file, 'proof_of_address', { capture })");
  });
});

describe('supporting and company documents', () => {
  it('a supporting document is camera from the SDK camera and upload from a picker', () => {
    const step = read('steps/SupportingDocumentsStep.tsx');
    expect(step).toContain("handlePick(cameraSlot.key, file, 'camera')");
    expect(step).toContain("handlePick(camera.target, picked, 'upload')");
    expect(step).toContain("handlePick(slot.key, file, 'upload')");
    expect(step).toContain("config.api.upload(file, 'supporting_document', { capture })");
  });

  it('a company document, only ever a picked file, is upload', () => {
    expect(read('steps/business-documents/use-group-upload.ts')).toContain(
      "config.api.upload(file, 'business_document', { capture: 'upload' })",
    );
  });
});

describe('the address photo', () => {
  const photo = () => new File([new Uint8Array([1])], 'door.jpg', { type: 'image/jpeg' });

  it('sends how it was captured', async () => {
    const api = { upload: vi.fn().mockResolvedValue('media_1') };
    await uploadAddressPhoto(api, photo(), 'camera');
    await uploadAddressPhoto(api, photo(), 'upload');
    expect(api.upload.mock.calls.map((call) => [call[1], call[2]])).toEqual([
      ['address_photo', { capture: 'camera' }],
      ['address_photo', { capture: 'upload' }],
    ]);
  });

  it('is camera from the SDK camera and upload from the file chooser', () => {
    expect(read('steps/address/AddressEntranceStep.tsx')).toContain("photo.current?.pick(file, 'camera')");
    expect(read('components/AddressPhotoUpload.tsx')).toContain("if (file) pick(file, 'upload');");
  });
});
