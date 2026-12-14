import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { PendingPhotoCard, SavingLabel } from './PendingPhotoCard';
import { takeFrozenPhoto } from '../lib/photo-mode';
import { pendingFor, photoSaving, savePhoto, type PendingPhoto, type PhotoSaveStatus } from '../lib/photo-save';

// The moment after the shutter on the photo camera (user, 2026-12-12: "it
// waits a little for 1–3 seconds before changing to the preview ... if I
// should take the document away or keep holding it"). The frame freezes with
// the flash and "Got it" in the same tick as the press; the step shows the
// photo the moment it exists and saves it behind it; a failure stays on the
// preview with Retake and Try again.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');
const noop = () => undefined;

/** A promise and its resolvers, to hold a slow encode or upload open. */
function held<T>() {
  let resolve!: (value: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function canvasFactory() {
  const drawn: unknown[] = [];
  const createCanvas = (width: number, height: number) => ({
    width,
    height,
    getContext: () => ({ drawImage: (source: unknown) => void drawn.push(source) }),
    toBlob: noop,
  });
  return { createCanvas, drawn };
}

const photoFile = () => new File([new Uint8Array(10)], 'proof-of-address.jpg', { type: 'image/jpeg' });

describe('the shutter freezes the frame before anything is encoded', () => {
  const video = { videoWidth: 1920, videoHeight: 1080 };

  it('shows the frozen frame and its feedback before a slow encode resolves', async () => {
    const encode = held<Blob>();
    const { createCanvas, drawn } = canvasFactory();
    const events: string[] = [];
    const taking = takeFrozenPhoto({
      video,
      createCanvas,
      encode: () => encode.promise,
      frozen: () => events.push('frozen'),
      photo: () => events.push('photo'),
      failed: () => events.push('failed'),
    });
    // Same tick as the press: the frame is drawn and the camera told.
    expect(events).toEqual(['frozen']);
    expect(drawn).toEqual([video]);
    await Promise.resolve();
    expect(events).toEqual(['frozen']);
    encode.resolve(new Blob(['x'], { type: 'image/jpeg' }));
    await taking;
    expect(events).toEqual(['frozen', 'photo']);
  });

  it('gives the live feed back when the frame cannot be encoded', async () => {
    const { createCanvas } = canvasFactory();
    const events: string[] = [];
    await takeFrozenPhoto({
      video,
      createCanvas,
      encode: () => Promise.reject(new Error('no')),
      frozen: () => events.push('frozen'),
      photo: () => events.push('photo'),
      failed: () => events.push('failed'),
    });
    expect(events).toEqual(['frozen', 'failed']);
  });

  it('does nothing while the video has no picture', () => {
    const { createCanvas } = canvasFactory();
    const frozen = vi.fn();
    expect(
      takeFrozenPhoto({ video: { videoWidth: 0, videoHeight: 0 }, createCanvas, encode: vi.fn(), frozen, photo: noop, failed: noop }),
    ).toBe(false);
    expect(frozen).not.toHaveBeenCalled();
  });

  it('says "Got it" over the frozen frame, with the flash or, with reduced motion, a fade', () => {
    const camera = read('components/PhotoCamera.tsx');
    expect(camera).toContain("const shown = frozen ? { hint: t(PHOTO_COPY.taken), tone: 'ready' as const } : lit;");
    expect(camera).toContain('<FrozenFrame canvas={frozen} mirror={mirror} />');
    expect(camera).toContain('kind={shutterMark(reduceMotion)}');
    expect(camera).toContain('navigator.vibrate?.(20)');
    // The photo is the frozen frame: no still is taken after the press.
    expect(camera).not.toContain('takePhoto');
    expect(read('lib/photo-mode.ts')).not.toMatch(/new env\.ImageCapture|takePhoto\(\)/);
  });
});

describe('the step shows the photo before the upload finishes', () => {
  it('reports saving synchronously, before a slow upload resolves, then clears on success', async () => {
    const upload = held<boolean>();
    const heard: (PhotoSaveStatus | null)[] = [];
    const saving = savePhoto(() => upload.promise, (status) => heard.push(status));
    expect(heard).toEqual(['saving']);
    await Promise.resolve();
    expect(heard).toEqual(['saving']);
    upload.resolve(true);
    expect(await saving).toBe(true);
    expect(heard).toEqual(['saving', null]);
  });

  it('draws the photo as an unticked page with "Saving…" and that the document can be put down', () => {
    const pending: PendingPhoto = { key: '', file: photoFile(), status: 'saving' };
    const html = renderToStaticMarkup(<PendingPhotoCard pending={pending} label="Utility bill" onRetry={noop} onRetake={noop} />);
    expect(html).toContain('data-pending-photo="saving"');
    expect(html).toContain('Saving…');
    expect(html).toContain('Got it. You can put the document down.');
    expect(html).not.toContain('data-uploaded-page-tick');
    expect(html).not.toContain('Retake');
    expect(html).toMatch(/role="status" aria-live="polite"/);
  });

  it('holds Continue as "Saving…" while the photo saves', () => {
    expect(renderToStaticMarkup(<SavingLabel />)).toContain('Saving…');
    expect(photoSaving({ key: 'a', file: photoFile(), status: 'saving' })).toBe(true);
    expect(photoSaving({ key: 'a', file: photoFile(), status: 'failed' })).toBe(false);
    expect(photoSaving(null)).toBe(false);
    expect(pendingFor({ key: 'a', file: photoFile(), status: 'saving' }, 'b')).toBeNull();
  });

  it('is wired into proof of address, the supporting documents and the company documents', () => {
    const poa = read('steps/use-poa-upload.tsx');
    expect(poa).toContain("onPhoto={(file) => photo.start('', file, (taken) => upload(taken, 'camera', undefined, photo.retry))}");
    const poaStep = read('steps/ProofOfAddressStep.tsx');
    expect(poaStep).toContain('<PendingPhotoCard pending={pendingPhoto}');
    expect(poaStep).toContain('{savingPhoto ? <SavingLabel /> : t(\'common.continue\')}');
    const supporting = read('steps/SupportingDocumentsStep.tsx');
    expect(supporting).toContain('onPhoto={(file) => savePhoto(cameraSlot.key, file)}');
    expect(supporting).toContain("pickRef.current(key, taken, 'camera', undefined, photo.retry)");
    expect(supporting).toContain('<SavingLabel />');
    expect(read('steps/SupportingDocumentCard.tsx')).toContain('<PendingPhotoCard');
    const business = read('steps/BusinessDocumentsStep.tsx');
    expect(business).toContain('onPhoto={(file) => docs.savePhoto(cameraGroup, file)}');
    expect(business).toContain('<SavingLabel />');
    expect(read('steps/business-documents/use-group-upload.ts')).toContain("uploadRef.current(group, taken, 'camera', photo.retry)");
    expect(read('steps/business-documents/DocumentDropZone.tsx')).toContain('<PendingPhotoCard');
  });
});

describe('an upload failure is shown on the preview', () => {
  it('reports failed when the upload refuses or throws', async () => {
    const heard: (PhotoSaveStatus | null)[] = [];
    expect(await savePhoto(async () => false, (s) => heard.push(s))).toBe(false);
    expect(await savePhoto(() => Promise.reject(new Error('offline')), (s) => heard.push(s))).toBe(false);
    expect(heard).toEqual(['saving', 'failed', 'saving', 'failed']);
  });

  it('keeps the photo with Retake and Try again', () => {
    const pending: PendingPhoto = { key: 'bank', file: photoFile(), status: 'failed' };
    const html = renderToStaticMarkup(<PendingPhotoCard pending={pending} label="Bank statement" onRetry={noop} onRetake={noop} />);
    expect(html).toContain('data-pending-photo="failed"');
    expect(html).toContain('Bank statement');
    expect(html).toContain('Retake');
    expect(html).toMatch(/Try again/i);
    expect(html).not.toContain('Saving…');
    expect(html).not.toContain('data-uploaded-page-tick');
  });
});
