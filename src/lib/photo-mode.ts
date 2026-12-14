// ─── Photo mode: the document camera's look without the scan ────────────────
//
// The decisions components/PhotoCamera.tsx makes, kept free of React and the
// DOM so they can be tested on their own. Photo mode has no auto-capture, no
// corner, framing or text gate, no guide and no live instruction: the shutter
// is always enabled and takes the photo as it is.
//
// Mirrors the React Native SDK's components/viewfinder/photoMode.ts.

import { IMAGE_MAX_BYTES } from './upload-limits';
import type { LightLevel } from './light-level';

/**
 * Photo mode's own words, as text keys (fixed, not customisable, beside the
 * scan's camera captions): read each with t().
 */
export const PHOTO_COPY = {
  /** The shutter's accessible name. */
  shutter: 'uploadDocument.photo.shutter',
  /** The upload button's screen-reader hint: the photo may not be of a document. */
  uploadHint: 'uploadDocument.photo.uploadHint',
  /** The instruction for a document photo. */
  fitDocument: 'uploadDocument.photo.fitDocument',
  /** The entrance photo's title and instruction. */
  entranceTitle: 'uploadDocument.photo.entranceTitle',
  fitEntrance: 'uploadDocument.photo.fitEntrance',
  /** Shown when the device has no camera at all. */
  noCamera: 'general.camera.notFound',
  /** Over the frozen frame, the moment the shutter is pressed. */
  taken: 'uploadDocument.photo.taken',
} as const;

/**
 * What photo mode hands the shutter: nothing ever holds it. No gate (blocked
 * reason), no dwell ring (progress), never shown busy. A second tap while a
 * capture is in flight is dropped by the camera's own guard, not by disabling
 * the button.
 */
export const PHOTO_SHUTTER = {
  busy: false,
  progress: 0,
  blockedReason: null,
} as const;

/** The caller's optional instruction, as the neutral pill shows it; null for none. */
export function photoHint(instruction: string | null | undefined): string | null {
  return instruction?.trim() || null;
}

/** The document camera's light warnings, as text keys. */
export const PHOTO_LIGHT_COPY = {
  bright: 'uploadDocument.camera.tooBright',
  dark: 'uploadDocument.camera.tooDark',
} as const;

/**
 * The line under the top bar: the document camera's light warning while the
 * light is wrong (amber, `warning`), else the caller's own instruction
 * (neutral), else nothing. Only a warning; the shutter still takes the photo.
 */
export function photoLightHint(
  level: LightLevel,
  instruction: string | null,
  t: (key: string) => string,
): { hint: string | null; tone: 'neutral' | 'warning' } {
  if (level === 'bright' || level === 'dark') return { hint: t(PHOTO_LIGHT_COPY[level]), tone: 'warning' };
  return { hint: instruction, tone: 'neutral' };
}

/**
 * The camera's two ways out. Back closes only the camera and returns to the
 * step; close is the flow's own close (what the modal header's X calls),
 * null when the flow cannot be closed, so no X is drawn. Close leaves the
 * camera up: the flow first asks "Leave verification?", and Keep going must
 * return to the camera as it was. Leave unmounts it with the flow.
 */
export function photoCameraExits(p: {
  /** Hide the camera; the step underneath is unchanged. */
  dismiss: () => void;
  /** The flow's close, or null when it is disabled. */
  flowClose: (() => void) | null;
}): { back: () => void; close: (() => void) | null } {
  const { dismiss, flowClose } = p;
  return {
    back: dismiss,
    close: flowClose ? () => flowClose() : null,
  };
}

/**
 * Esc is back while the camera is open, and only back: it must not reach the
 * dialog, whose own Esc closes the whole flow. True when the key was taken.
 */
export function handlePhotoCameraKey(
  event: { key: string; preventDefault: () => void; stopPropagation: () => void },
  back: () => void,
): boolean {
  if (event.key !== 'Escape' && event.key !== 'Esc') return false;
  event.preventDefault();
  event.stopPropagation();
  back();
  return true;
}

/** A file name from what is being photographed: lower case, hyphenated, `.jpg`. */
export function photoFileName(subject: string | null | undefined): string {
  const slug = (subject ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'photo'}.jpg`;
}

// ─── The still ──────────────────────────────────────────────────────────────

/** JPEG at quality 0.9, as the system camera path used to deliver. */
export const PHOTO_JPEG_QUALITY = 0.9;

interface StillCanvas {
  width: number;
  height: number;
  getContext(kind: '2d'): { drawImage(source: unknown, x: number, y: number, w: number, h: number): void } | null;
  toBlob(callback: (blob: Blob | null) => void, type: string, quality: number): void;
}

/** The pieces of the browser the capture uses, injectable for tests. */
export interface StillEnvironment {
  createCanvas: (width: number, height: number) => StillCanvas;
}

/** A canvas of the given size, as the page draws it. */
export function browserCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function browserStillEnvironment(): StillEnvironment {
  return { createCanvas: (width, height) => browserCanvas(width, height) as unknown as StillCanvas };
}

function encode(canvas: StillCanvas, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The photo could not be encoded.'))), 'image/jpeg', quality);
  });
}

/**
 * Draws `source` (`width` × `height`) to a canvas and encodes it as a JPEG at
 * quality 0.9. Full resolution; only a photo that would be refused as over
 * the upload cap (5 MB) is drawn again smaller until it fits, so the caller's
 * own size check does not turn a good photo away.
 */
export async function encodeStill(
  env: StillEnvironment,
  source: unknown,
  width: number,
  height: number,
  maxBytes: number = IMAGE_MAX_BYTES,
): Promise<Blob> {
  let w = width;
  let h = height;
  for (let attempt = 0; ; attempt += 1) {
    const canvas = env.createCanvas(w, h);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('The photo could not be drawn.');
    ctx.drawImage(source, 0, 0, w, h);
    const blob = await encode(canvas, PHOTO_JPEG_QUALITY);
    if (blob.size <= maxBytes || attempt >= 3) return blob;
    // JPEG size scales roughly with area: aim a little under the cap.
    const scale = Math.sqrt(maxBytes / blob.size) * 0.9;
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
  }
}

/**
 * The frame on screen at the shutter, drawn at the video's native resolution
 * in the same tick as the press: the camera shows it over the feed (the frozen
 * frame) and encodes it (encodeStill) as the photo. That frame is the photo,
 * not a still taken after it (`ImageCapture.takePhoto` refocused and took up to
 * 4 s on some phones, after the person had been told to put the document
 * down; user, 2026-12-12: "it waits a little for 1–3 seconds"). The feed is
 * the document camera's own size (lib/capture-settings documentCaptureSize),
 * the one the scan's photos are taken at. Null while the video has no picture.
 */
export function freezeFrame<C extends StillCanvas>(
  video: { videoWidth: number; videoHeight: number },
  createCanvas: (width: number, height: number) => C,
): C | null {
  const { videoWidth: width, videoHeight: height } = video;
  if (!width || !height) return null;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, width, height);
  return canvas;
}

/**
 * The shutter, in order: the frame is frozen and `frozen` hears it in the same
 * tick as the press (the camera draws it over the feed with the flash and
 * "Got it"), and only then is it encoded; `photo` hears the encoded still,
 * `failed` a frame that could not be encoded (the live feed comes back). False
 * when there was no picture to freeze, so nothing happened.
 */
export function takeFrozenPhoto<C extends StillCanvas>(p: {
  video: { videoWidth: number; videoHeight: number };
  createCanvas: (width: number, height: number) => C;
  encode: (frame: C) => Promise<Blob>;
  frozen: (frame: C) => void;
  photo: (blob: Blob) => void;
  failed: () => void;
}): false | Promise<void> {
  const frame = freezeFrame(p.video, p.createCanvas);
  if (!frame) return false;
  p.frozen(frame);
  return p.encode(frame).then(p.photo, p.failed);
}

/**
 * What marks the shutter over the frozen frame: the white flash, or with
 * reduced motion a dim veil fading in instead (no flash).
 */
export function shutterMark(reduceMotion: boolean): 'flash' | 'fade' {
  return reduceMotion ? 'fade' : 'flash';
}

/** The still as the File the step's file input would have handed over. */
export function stillFile(blob: Blob, name: string, now: number = Date.now()): File {
  return new File([blob], name, { type: 'image/jpeg', lastModified: now });
}
