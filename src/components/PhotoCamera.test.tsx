import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { PhotoOverlay, type PhotoOverlayProps } from './viewfinder/PhotoOverlay';
import { TopBar } from './viewfinder/ImmersiveControls';
import { defaultText } from '../i18n/translate';
import {
  PHOTO_COPY,
  PHOTO_JPEG_QUALITY,
  PHOTO_SHUTTER,
  encodeStill,
  freezeFrame,
  handlePhotoCameraKey,
  photoCameraExits,
  photoFileName,
  photoHint,
  photoLightHint,
  shutterMark,
  stillFile,
  type StillEnvironment,
} from '../lib/photo-mode';

// "Take a photo" inside the SDK (components/PhotoCamera.tsx): the document
// camera's look without the scan. Pinned on the rendered overlay, the pure
// decisions in lib/photo-mode.ts, and the source where the wiring is a line
// nothing errors without.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');
const noop = () => undefined;

function overlay(over: Partial<PhotoOverlayProps> = {}) {
  return renderToStaticMarkup(
    <PhotoOverlay
      title="Proof of address"
      hint={defaultText(PHOTO_COPY.fitDocument)}
      onCapture={noop}
      onBack={noop}
      onClose={noop}
      onUpload={noop}
      cameraChoice={null}
      hasTorch={false}
      torch={false}
      onToggleTorch={noop}
      primaryColor="#5645F5"
      {...over}
    />,
  );
}

const TWO_CAMERAS = {
  cameras: [
    { deviceId: 'a', label: 'Built-in camera' },
    { deviceId: 'b', label: 'Desk camera' },
  ],
  currentId: 'a',
  onChoose: noop,
};

describe('the photo camera has no scanning', () => {
  const html = overlay();

  it('draws no guide, sample document or scan frame', () => {
    expect(html).not.toContain('<canvas');
    expect(html).not.toContain('<svg viewBox');
    expect(html).not.toMatch(/FRONT|BACK|Front|Back of/);
  });

  it('keeps the shutter enabled, with a camera glyph and its own name', () => {
    const shutter = html.match(/<button[^>]*aria-label="Take photo"[^>]*>/)?.[0];
    expect(shutter).toBeDefined();
    expect(shutter).not.toContain('disabled');
    expect(shutter).not.toContain('aria-disabled');
    expect(shutter).not.toContain('cursor-not-allowed');
    expect(html).not.toContain('Capture document');
    expect(PHOTO_SHUTTER).toEqual({ busy: false, progress: 0, blockedReason: null });
  });

  it('names what is photographed and shows the instruction as a neutral pill', () => {
    expect(html).toContain('>Proof of address</span>');
    expect(html).toContain('Fit the whole document in view');
    // A plain instruction stands on its words alone: no icon (2026-12-02).
    const pill = html.match(/<div role="status"[\s\S]*?<\/div>/)?.[0] ?? '';
    expect(pill).toContain('Fit the whole document in view');
    expect(pill).not.toContain('<svg');
  });

  it('offers Upload with the existing label and a hint outside it', () => {
    expect(html).toMatch(/<button[^>]*aria-label="Upload a photo instead"[^>]*aria-describedby="([^"]+)"/);
    const id = html.match(/aria-label="Upload a photo instead"[^>]*aria-describedby="([^"]+)"/)![1];
    expect(html).toContain(`<span id="${id}" class="sr-only">Choose a photo instead of using the camera.</span>`);
  });

  it('has back on the left and the flow close on the right, and no X when close is off', () => {
    expect(html).toContain('aria-label="Go back"');
    expect(html).toContain('aria-label="Close"');
    expect(overlay({ onClose: null })).not.toContain('aria-label="Close"');
  });

  it('shows no pill without an instruction, and the torch only when the camera has one', () => {
    expect(overlay({ hint: null })).not.toContain('role="status"');
    expect(html).not.toContain('Turn on the torch');
    expect(overlay({ hasTorch: true })).toContain('aria-label="Turn on the torch"');
  });

  it('leaves Upload out when the caller does', () => {
    expect(overlay({ onUpload: null })).not.toContain('Upload a photo instead');
  });

  it('captions Upload, as the document camera does', () => {
    expect(html).toContain('>Upload</span>');
  });

  it('offers Switch camera, captioned, at the start of the bottom row with two cameras or more', () => {
    expect(html).not.toContain('Switch camera');
    const two = overlay({ cameraChoice: TWO_CAMERAS });
    expect(two).toMatch(/<button[^>]*aria-label="Switch camera"[^>]*aria-haspopup="dialog"/);
    expect(two).toContain('>Switch camera</span>');
    // Before the shutter, and Upload after it (the document camera's desktop row).
    expect(two.indexOf('aria-label="Switch camera"')).toBeLessThan(two.indexOf('aria-label="Take photo"'));
    expect(two.indexOf('aria-label="Take photo"')).toBeLessThan(two.indexOf('aria-label="Upload a photo instead"'));
    // The close keeps the end of the top bar.
    expect(two).toContain('aria-label="Close"');
    const one = overlay({ cameraChoice: { ...TWO_CAMERAS, cameras: TWO_CAMERAS.cameras.slice(0, 1) } });
    expect(one).not.toContain('Switch camera');
  });

  it('shows the light warning in place of the instruction, in the warning tone', () => {
    const t = (key: string) => defaultText(key);
    expect(photoLightHint('ok', 'Fit it', t)).toEqual({ hint: 'Fit it', tone: 'neutral' });
    expect(photoLightHint('ok', null, t)).toEqual({ hint: null, tone: 'neutral' });
    expect(photoLightHint('bright', 'Fit it', t)).toEqual({
      hint: defaultText('uploadDocument.camera.tooBright'),
      tone: 'warning',
    });
    expect(photoLightHint('dark', null, t).tone).toBe('warning');
    const warned = overlay({ hint: defaultText('uploadDocument.camera.tooDark'), hintTone: 'warning' });
    const pill = warned.match(/<div role="status"[\s\S]*?<\/div>/)?.[0] ?? '';
    expect(pill).toContain('<svg');
  });

  it('takes only a trimmed instruction', () => {
    expect(photoHint('  ')).toBeNull();
    expect(photoHint(undefined)).toBeNull();
    expect(photoHint(' Fit it ')).toBe('Fit it');
  });
});

describe('the ways out', () => {
  it('back only closes the camera', () => {
    const dismiss = vi.fn();
    const flowClose = vi.fn();
    photoCameraExits({ dismiss, flowClose }).back();
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(flowClose).not.toHaveBeenCalled();
  });

  it('close calls the flow close and leaves the camera up (Keep going returns to it)', () => {
    const dismiss = vi.fn();
    const flowClose = vi.fn();
    photoCameraExits({ dismiss, flowClose }).close!();
    expect(flowClose).toHaveBeenCalledTimes(1);
    expect(dismiss).not.toHaveBeenCalled();
  });

  it('has no close when the flow close is disabled', () => {
    expect(photoCameraExits({ dismiss: noop, flowClose: null }).close).toBeNull();
  });

  it('the close is the one the modal header X calls, null when it cannot close', () => {
    // The header X and the immersive close are one handler: it asks "Leave
    // verification?" mid-flow, then puts the applicant's Close on the journey
    // (drop-off insights).
    const modal = read('components/VerificationModal.tsx');
    expect(modal).toContain('<ImmersiveCloseContext.Provider value={dismissBlocked ? null : requestClose}>');
    expect(modal).toContain('onClose={requestClose}');
    expect(read('components/PhotoCamera.tsx')).toContain('const flowClose = useImmersiveClose();');
  });

  it('Esc is back, and is kept from the dialog', () => {
    const back = vi.fn();
    const event = { key: 'Escape', preventDefault: vi.fn(), stopPropagation: vi.fn() };
    expect(handlePhotoCameraKey(event, back)).toBe(true);
    expect(back).toHaveBeenCalledTimes(1);
    expect(event.stopPropagation).toHaveBeenCalled();
    const other = { key: 'Enter', preventDefault: vi.fn(), stopPropagation: vi.fn() };
    expect(handlePhotoCameraKey(other, back)).toBe(false);
    expect(back).toHaveBeenCalledTimes(1);
    // On the window's capture phase, so it runs before the dialog's own Esc.
    expect(read('components/PhotoCamera.tsx')).toContain("window.addEventListener('keydown', onKey, true)");
  });
});

/** A canvas that records what was drawn and answers a blob of `size` bytes. */
function fakeEnv(opts: { size?: (w: number, h: number) => number } = {}) {
  const canvases: { width: number; height: number; drawn: unknown[]; type?: string; quality?: number }[] = [];
  const env: StillEnvironment = {
    createCanvas: (width, height) => {
      const record = { width, height, drawn: [] as unknown[], type: undefined as string | undefined, quality: undefined as number | undefined };
      canvases.push(record);
      return {
        width,
        height,
        getContext: () => ({ drawImage: (source: unknown) => void record.drawn.push(source) }),
        toBlob: (cb, type, quality) => {
          record.type = type;
          record.quality = quality;
          cb(new Blob([new Uint8Array(opts.size ? opts.size(width, height) : 10)], { type }));
        },
      };
    },
  };
  return { env, canvases };
}

describe('the still', () => {
  const video = { videoWidth: 1920, videoHeight: 1080 };

  it('freezes the frame on screen at the press, at the video\'s native resolution, in the same tick', () => {
    const { env, canvases } = fakeEnv();
    const frame = freezeFrame(video, env.createCanvas);
    // Synchronous: drawn before anything is awaited, so it is over the feed at once.
    expect(frame).not.toBeNull();
    expect(canvases).toHaveLength(1);
    expect(canvases[0]).toMatchObject({ width: 1920, height: 1080 });
    expect(canvases[0]!.drawn[0]).toBe(video);
  });

  it('freezes nothing while the video has no picture', () => {
    const { env, canvases } = fakeEnv();
    expect(freezeFrame({ videoWidth: 0, videoHeight: 0 }, env.createCanvas)).toBeNull();
    expect(canvases).toHaveLength(0);
  });

  it('encodes the frozen frame itself as the photo, a JPEG at 0.9', async () => {
    const { env, canvases } = fakeEnv();
    const frame = freezeFrame(video, env.createCanvas)!;
    const blob = await encodeStill(env, frame, frame.width, frame.height);
    expect(canvases[1]).toMatchObject({ width: 1920, height: 1080, type: 'image/jpeg', quality: 0.9 });
    expect(canvases[1]!.drawn[0]).toBe(frame);
    expect(blob.type).toBe('image/jpeg');
    expect(PHOTO_JPEG_QUALITY).toBe(0.9);
  });

  it('marks the shutter with the flash, or a fade with reduced motion', () => {
    expect(shutterMark(false)).toBe('flash');
    expect(shutterMark(true)).toBe('fade');
  });

  it('only shrinks a photo the upload cap would refuse', async () => {
    const { env, canvases } = fakeEnv({ size: (w, h) => Math.round((w * h) / 2) });
    const blob = await encodeStill(env, video, 4000, 3000, 2_000_000);
    expect(canvases[0]).toMatchObject({ width: 4000, height: 3000 });
    expect(canvases.length).toBeGreaterThan(1);
    expect(blob.size).toBeLessThanOrEqual(2_000_000);
  });

  it('is handed over as a JPEG File with a sensible name', () => {
    const file = stillFile(new Blob(['x']), photoFileName('Proof of Address'), 1);
    expect(file).toBeInstanceOf(File);
    expect(file.type).toBe('image/jpeg');
    expect(file.name).toBe('proof-of-address.jpg');
    expect(photoFileName('Bank statement (3 months)')).toBe('bank-statement-3-months.jpg');
    expect(photoFileName('')).toBe('photo.jpg');
  });
});

describe('the camera itself', () => {
  const camera = read('components/PhotoCamera.tsx');

  it('reuses the scan stream, torch and permission handling', () => {
    expect(camera).toContain("facingMode: 'environment'");
    expect(camera).toContain('useTorch(camera.stream)');
    expect(camera).toContain('useCameraPrimer()');
    expect(camera).toContain("t('uploadDocument.camera.denied')");
    expect(camera).toContain("t('uploadDocument.camera.uploadInstead')");
  });

  it('takes the surface on a phone, and the taller window on a desktop once the camera runs', () => {
    expect(camera).toContain('const takesSurface = desktop ? windowed : true;');
    expect(camera).toContain('setImmersiveCapture(takesSurface)');
    expect(camera).toContain("const windowed = p.desktop && device !== 'none' && !needsPrimer && !failed;");
    // The document camera's desktop window floor, and its full-bleed video.
    expect(camera).toContain("windowed && 'xl:min-h-[min(720px,86vh)]'");
    expect(read('steps/DocumentCaptureStep.tsx')).toContain('xl:min-h-[min(720px,86vh)]');
    expect(camera).toContain("windowed && 'absolute inset-0'");
    // The flow's close is in the camera's top bar wherever the header is hidden.
    expect(camera).toContain('onClose={close}');
  });

  it("opens the document camera's remembered camera and offers its chooser", () => {
    expect(camera).toContain('rememberChoice: true');
    expect(camera).toContain('cameraChoice={cameraChoice}');
    expect(camera).toContain('onChoose: camera.chooseCamera');
    expect(camera).toContain('useLightLevel(camera.videoRef');
  });

  it('takes focus as it opens, and the hook gives it back to the trigger', () => {
    expect(camera).toContain('rootRef.current?.focus(');
    const hook = read('hooks/usePhotoCamera.ts');
    expect(hook).toContain('triggerRef.current = active instanceof HTMLElement ? active : null;');
    expect(hook).toContain('trigger.focus(');
  });
});

describe('the scan is unchanged', () => {
  it('still shows the side badge and no close in its top bar', () => {
    const html = renderToStaticMarkup(
      <TopBar onBack={noop} documentLabel="Passport" side="front" primaryColor="#5645F5" />,
    );
    expect(html).not.toContain('aria-label="Close"');
    expect(html).toContain('aria-label="Go back"');
  });

  it('passes no photo-mode options to its overlays', () => {
    for (const rel of ['components/viewfinder/ImmersiveOverlay.tsx', 'components/viewfinder/InlineOverlay.tsx']) {
      const code = read(rel);
      expect({ rel, icon: code.includes('shutterIcon') }).toEqual({ rel, icon: false });
    }
    // Close is in the scan's top bar only in the desktop window, whose header
    // (and its close) the camera hides; a phone's scan bar keeps the chooser.
    expect(read('components/viewfinder/InlineOverlay.tsx')).not.toContain('onClose');
    expect(read('components/viewfinder/ImmersiveOverlay.tsx')).toContain('onClose={desktop ? onClose : null}');
    const bar = read('components/viewfinder/ImmersiveBottomBar.tsx');
    expect(bar).toContain('icon: ShutterIcon = ScanLine');
    expect(bar).toContain("label ?? t('uploadDocument.cameraBar.capture')");
    expect(defaultText('uploadDocument.cameraBar.capture')).toBe('Capture document');
  });
});

/** Every non-test source file under src, relative to it. */
function sources(): string[] {
  return readdirSync(src, { recursive: true }).filter(
    (rel) =>
      /\.tsx?$/.test(rel) &&
      !/\.test\.tsx?$/.test(rel) &&
      !rel.split(/[\\/]/).some((part) => part === 'node_modules' || part === 'generated'),
  );
}

describe('the wiring', () => {
  it('leaves no capture= file input for "take a photo"', () => {
    // A file input carrying `capture` (any value), not a component's own prop.
    const offenders = sources().filter((rel) => {
      const code = read(rel);
      return /<input\b[^>]*\bcapture=/.test(code) || /capture="(environment|user)"/.test(code);
    });
    expect(sources()).toContain('steps/use-poa-upload.tsx');
    expect(offenders).toEqual([]);
  });

  it('renders the SDK camera on each step that takes a photo', () => {
    for (const rel of [
      'steps/use-poa-upload.tsx',
      'steps/SupportingDocumentsStep.tsx',
      'steps/address/AddressEntranceStep.tsx',
    ]) {
      expect({ rel, camera: read(rel).includes('<PhotoCamera') }).toEqual({ rel, camera: true });
    }
  });

  it('opens the camera from each "take a photo" control', () => {
    expect(read('steps/use-poa-upload.tsx')).toContain('takePhoto: () => camera.show(null)');
    expect(read('steps/ProofOfAddressStep.tsx')).toContain("cameraOpen && 'hidden'");
    expect(read('steps/SupportingDocumentCard.tsx')).toContain('const choose = () => (camera ? onTakePhoto() : inputRef.current?.click());');
    expect(read('steps/SupportingDocumentsStep.tsx')).toContain('onTakePhoto={() => camera.show(slot.key)}');
    const entrance = read('components/AddressPhotoUpload.tsx');
    // The empty dropzone, and Replace under the photo's card and on the restored stand-in.
    expect(entrance.match(/onClick=\{onTakePhoto\}/g)).toHaveLength(3);
  });

  it('keeps Upload a file as it was', () => {
    expect(read('steps/use-poa-upload.tsx')).toContain('<input ref={fileInput} type="file" accept={ACCEPTED_MIMES.join(\',\')}');
  });
});
