'use client';

// ===========================================================================
// Capture & encoding settings — compression strategy
// ===========================================================================
//
// We capture BOTH a video and a still image for each step. The video proves
// the capture happened live; the still image carries the quality burden for
// the server's facial comparison (selfie) and OCR (document). So we compress
// each artifact by how much quality it actually needs:
//
//   • VIDEO (liveness + document)  — AGGRESSIVE.
//       Low resolution + low frame rate + a hard ~500 kbps bitrate cap. A few
//       seconds of footage stays well under the 2 MB target. The video only
//       needs to be good enough for a human/heuristic liveness review.
//
//   • SELFIE still image           — MODERATE.
//       Captured at 640×480 (plenty for face matching) and JPEG quality 0.8.
//
//   • DOCUMENT still image         — CONSERVATIVE (read by machines).
//       The camera runs at a HIGHER resolution than the liveness camera so the
//       still stays sharp, it is encoded ONCE at JPEG quality 0.95, and it is
//       never downscaled below 1080 px wide — the server has to read small
//       text (ID numbers, dates) and decode the barcode on the back of a card,
//       whose modules are a few pixels wide. A phone that can carry it runs the
//       camera at 2560×1440 (documentCaptureSize). The document VIDEO is still
//       capped aggressively (bitrate + frame rate), so a higher camera
//       resolution does not blow up its size.
//
// Tune the knobs below to trade size against quality without hunting through
// the capture components.
// ===========================================================================

// --- Liveness / selfie camera (video is recorded from this stream) ---------
export const CAPTURE_WIDTH = 640;
export const CAPTURE_HEIGHT = 480;

/** The selfie camera on a computer (selfieCaptureSize). */
export const CAPTURE_WIDTH_WIDE = 1280;
export const CAPTURE_HEIGHT_WIDE = 720;
/** A viewport at least this wide (CSS px) draws the selfie feed large. */
const WIDE_VIEWPORT = 1024;

/**
 * The selfie camera's size. 640x480 everywhere left the feed visibly soft on
 * a computer (2026-12-01): the desktop dialog draws it five times its width,
 * so the face inside the window looked blurred. A wide viewport on a capable
 * device asks for 1280x720; a phone keeps 640x480, which it draws small, since
 * every analysed frame is copied at full size. The recording is capped by
 * bitrate (LIVENESS_VIDEO_BITRATE), so its size does not grow.
 */
export function selfieCaptureSize(
  device: CaptureDevice | undefined = typeof navigator === 'undefined' ? undefined : (navigator as CaptureDevice),
  viewportWidth: number = typeof window === 'undefined' ? 0 : window.innerWidth,
): VideoCaptureConstraints {
  const cores = device?.hardwareConcurrency ?? 0;
  const memory = device?.deviceMemory ?? HIGH_CAPTURE_MIN_MEMORY_GB;
  const capable = cores >= HIGH_CAPTURE_MIN_CORES && memory >= HIGH_CAPTURE_MIN_MEMORY_GB;
  return capable && viewportWidth >= WIDE_VIEWPORT
    ? { width: CAPTURE_WIDTH_WIDE, height: CAPTURE_HEIGHT_WIDE }
    : { width: CAPTURE_WIDTH, height: CAPTURE_HEIGHT };
}

// --- Document camera (higher res so the OCR still stays readable) ----------
export const DOCUMENT_CAPTURE_WIDTH = 1920;
export const DOCUMENT_CAPTURE_HEIGHT = 1080;
/** The document camera on a device that can carry it (documentCaptureSize). */
export const DOCUMENT_CAPTURE_WIDTH_HIGH = 2560;
export const DOCUMENT_CAPTURE_HEIGHT_HIGH = 1440;
/** A device needs at least this many cores and this much memory (GB) for the higher size. */
const HIGH_CAPTURE_MIN_CORES = 6;
const HIGH_CAPTURE_MIN_MEMORY_GB = 4;

/** What a browser says about the device, as far as the capture size needs it. */
export interface CaptureDevice {
  hardwareConcurrency?: number;
  /** Chromium only, in GB, capped at 8; absent on Safari and Firefox. */
  deviceMemory?: number;
}

/**
 * The size the document camera asks for.
 *
 * The still is a crop of one video frame, so the card in it has only as many
 * pixels as the stream gives it. At 1920×1080 a card that fills two thirds of
 * the frame is about 1,200 px wide, which left the barcode on the back of a
 * Nigerian driver's licence too soft for the server to decode once the phone's
 * own video noise reduction had smoothed it (2026-11-21), so its number fell to
 * a vision model, which misread a letter. 2560×1440 gives the same card 1.8
 * times the pixels.
 *
 * Only on a device that can carry it: the same stream is recorded as the
 * evidence clip, and encoding a larger frame on a small phone drops frames and
 * stutters the preview. A browser that does not report its memory is judged on
 * cores alone. Values are `ideal`, so a camera that cannot reach the size gives
 * its nearest.
 */
export function documentCaptureSize(
  device: CaptureDevice | undefined = typeof navigator === 'undefined' ? undefined : (navigator as CaptureDevice),
): VideoCaptureConstraints {
  const cores = device?.hardwareConcurrency ?? 0;
  const memory = device?.deviceMemory ?? HIGH_CAPTURE_MIN_MEMORY_GB;
  return cores >= HIGH_CAPTURE_MIN_CORES && memory >= HIGH_CAPTURE_MIN_MEMORY_GB
    ? { width: DOCUMENT_CAPTURE_WIDTH_HIGH, height: DOCUMENT_CAPTURE_HEIGHT_HIGH }
    : { width: DOCUMENT_CAPTURE_WIDTH, height: DOCUMENT_CAPTURE_HEIGHT };
}

// --- Frame rate (applies to every recorded stream) -------------------------
export const CAPTURE_FRAMERATE = 15;
export const CAPTURE_FRAMERATE_MAX = 20;

// --- Video bitrate cap (the main lever for video file size) ----------------
export const LIVENESS_VIDEO_BITRATE = 500_000; // 500 kbps
export const DOCUMENT_VIDEO_BITRATE = 500_000; // 500 kbps
/** Speech on a short evidence clip: enough to hear it, not a recording studio. */
export const DOCUMENT_AUDIO_BITRATE = 32_000; // 32 kbps

// --- Still-image JPEG quality ----------------------------------------------
export const SELFIE_IMAGE_QUALITY = 0.8; // moderate
export const DOCUMENT_IMAGE_QUALITY = 0.95; // conservative — keep text and barcode modules sharp

/** Document stills are never scaled narrower than this (OCR-critical). */
export const DOCUMENT_MIN_WIDTH = 1080;
/**
 * Upper bound for document stills. Above the largest crop a 2560×1440 stream
 * gives, so a still from the camera is never scaled down; it bounds an uploaded
 * photo, which can be many times larger.
 */
export const DOCUMENT_MAX_DIMENSION = 2600;

// ---------------------------------------------------------------------------
// Shared getUserMedia video constraints
// ---------------------------------------------------------------------------

export interface VideoCaptureConstraints {
  width: number;
  height: number;
}

/**
 * Build the `video` constraints for getUserMedia. All values are `ideal` so the
 * browser falls back gracefully when a device can't hit them exactly. The frame
 * rate is capped to keep recorded video small.
 */
export function buildVideoConstraints(
  facingMode: 'user' | 'environment',
  { width, height }: VideoCaptureConstraints = { width: CAPTURE_WIDTH, height: CAPTURE_HEIGHT },
): MediaTrackConstraints {
  return {
    facingMode: { ideal: facingMode },
    width: { ideal: width },
    height: { ideal: height },
    frameRate: { ideal: CAPTURE_FRAMERATE, max: CAPTURE_FRAMERATE_MAX },
  };
}

/**
 * Whether a live stream is coming from a user-facing (selfie) camera, so the
 * preview can be mirrored. Without mirroring a front camera the preview moves
 * the opposite way to the user, which makes anything they are trying to line up
 * awkward to aim.
 *
 * Mirrors unless there is POSITIVE evidence the camera faces away. The earlier
 * rule was the inverse — `facingMode !== 'environment'` — which mirrored on
 * `undefined` too, and `facingMode` is simply absent on several browsers, so a
 * rear camera that failed to report it got mirrored.
 *
 * The two evidence sources are deliberately different in kind: `facingMode` is
 * well supported on mobile, where a rear camera actually exists; a desktop
 * webcam usually reports nothing at all and is user-facing, so "no answer"
 * means front. The label check covers the remaining case — a mobile browser
 * that omits `facingMode` on a camera whose name says which way it points.
 *
 * One exception goes first: an iPhone or iPad used as a computer's camera
 * (Continuity Camera, "Alex's iPhone Camera") is the phone's BACK camera,
 * pointed at the document, so its preview is never mirrored: mirrored, the
 * document's text read backwards on screen (user, 2026-12-12, reversing the
 * 2026-12-11 choice to mirror it). It is decided by its name, since some
 * browsers report no facing for it. A phone's own browser never names its
 * cameras "iPhone", so this holds only on a computer.
 */
export function isFrontFacingStream(stream: MediaStream | null): boolean {
  const track = stream?.getVideoTracks()[0];
  if (!track) return false;

  const label = track.label ?? '';
  if (/\b(iphone|ipad)\b/i.test(label)) return false;

  const facingMode = track.getSettings?.().facingMode;
  if (facingMode === 'user') return true;
  if (facingMode === 'environment') return false;

  return !/\b(back|rear|environment)\b/i.test(track.label ?? '');
}

// ---------------------------------------------------------------------------
// MediaRecorder helpers
// ---------------------------------------------------------------------------

/**
 * Pick the best supported WebM codec: VP9 (better compression) → VP8 → plain
 * WebM. Returns `null` when the browser supports no usable container, so callers
 * can skip recording rather than throw.
 */
export function pickVideoMimeType(withAudio = false): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  // WebM first (smaller, and what most browsers record); MP4 for Safari, which
  // records only MP4 before 18.4 — without it no liveness recording was made on
  // those iPhones at all. The server accepts both.
  const candidates = [
    ...(withAudio
      ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/mp4;codecs=avc1,mp4a.40.2']
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8']),
    'video/webm',
    ...(withAudio ? [] : ['video/mp4;codecs=avc1']),
    'video/mp4',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return null;
}

/**
 * Create a bitrate-capped MediaRecorder for a stream. Returns the recorder plus
 * the codec-stripped base mimeType (e.g. `video/webm`) to use when assembling
 * the final Blob and uploading. Returns `null` when recording is unsupported.
 */
export function createVideoRecorder(
  stream: MediaStream,
  bitrate: number,
  audio?: MediaStream | null,
): { recorder: MediaRecorder; mimeType: string } | null {
  // Sound is a bonus on this clip: if a recorder cannot take it, record without.
  const audioTracks = audio?.getAudioTracks() ?? [];
  if (audioTracks.length > 0) {
    const mixed = new MediaStream([...stream.getVideoTracks(), ...audioTracks]);
    const withAudio = openRecorder(mixed, pickVideoMimeType(true), {
      videoBitsPerSecond: bitrate,
      audioBitsPerSecond: DOCUMENT_AUDIO_BITRATE,
    });
    if (withAudio) return withAudio;
  }
  return openRecorder(stream, pickVideoMimeType(), { videoBitsPerSecond: bitrate });
}

function openRecorder(
  stream: MediaStream,
  mimeType: string | null,
  bitrates: MediaRecorderOptions,
): { recorder: MediaRecorder; mimeType: string } | null {
  if (!mimeType) return null;
  try {
    const recorder = new MediaRecorder(stream, { mimeType, ...bitrates });
    // Strip codec params (e.g. ";codecs=vp9") — the upload endpoint rejects them.
    return { recorder, mimeType: mimeType.split(';')[0] };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Dev-only size logging
// ---------------------------------------------------------------------------

// Minimal ambient declaration — this SDK is browser-only and doesn't depend on
// @types/node, but consumer bundlers (Next.js, webpack, Vite) inline
// `process.env.NODE_ENV`, so we read it directly behind a `typeof` guard.
declare const process: { env?: { NODE_ENV?: string } } | undefined;

function isDevMode(): boolean {
  try {
    return typeof process !== 'undefined' && process?.env?.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

/** Log a captured artifact's size to the console in development only. */
export function logCaptureSize(label: string, data: Blob | string): void {
  if (!isDevMode()) return;
  let bytes: number;
  if (typeof data === 'string') {
    const raw = data.includes(',') ? data.split(',')[1] : data;
    bytes = Math.ceil((raw.length * 3) / 4);
  } else {
    bytes = data.size;
  }
  // eslint-disable-next-line no-console
  console.log(`[Verification] ${label}: ${(bytes / 1024).toFixed(1)} KB`);
}

/**
 * Whether a camera gave a smaller picture than was asked for: its long side
 * under nine tenths of the asked long side (long sides, so a phone held
 * upright, which reports width and height swapped, compares like for like).
 * Unknown when the browser does not report a size: then nothing is done.
 *
 * Why it happens: the frame-rate ceiling (CAPTURE_FRAMERATE_MAX) is a hard
 * limit, and a camera that offers 1280x720 only at 30 frames a second (Safari
 * on a Mac's own camera, among others) meets it with a smaller mode instead.
 * The desktop dialog then draws a 640-wide picture across 1,300 px and the
 * face looks blurred (user report 2026-12-11).
 */
export function belowRequestedSize(
  settings: { width?: number; height?: number },
  wanted: VideoCaptureConstraints,
): boolean {
  if (!settings.width || !settings.height) return false;
  const got = Math.max(settings.width, settings.height);
  const asked = Math.max(wanted.width, wanted.height);
  return got < asked * 0.9;
}

/** The constraints that ask again for the size, without the frame-rate ceiling. */
export function sizeFirstConstraints({ width, height }: VideoCaptureConstraints): MediaTrackConstraints {
  return {
    width: { ideal: width },
    height: { ideal: height },
    frameRate: { ideal: CAPTURE_FRAMERATE },
  };
}
