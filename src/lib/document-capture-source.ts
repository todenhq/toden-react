// How each ID document photo came to be: the SDK's own camera, or a file the
// person picked. The upload tells the server (`capture`), and the result shows it.
//
// The source belongs to the photo, so it is kept by the photo itself (its data
// URL) rather than by the step: the step's own state dies when it unmounts,
// and the same photo comes back to it on Back from liveness, or when a
// multi-ID run reopens an ID, and is uploaded again from there. Keyed by the
// photo, its source comes back with it. A photo with no source known (none
// should be) uploads without one, which the server reads as "not said".

import type { UploadCapture, UploadOptions } from '../services/api';

/** Enough for both sides of every ID a multi-ID run takes, and their retakes. */
const KEPT = 16;

const sources = new Map<string, UploadCapture>();

/** Remembers how [image] was captured. */
export function rememberCaptureSource(image: string, source: UploadCapture): void {
  sources.delete(image);
  sources.set(image, source);
  while (sources.size > KEPT) {
    const oldest = sources.keys().next().value;
    if (oldest === undefined) break;
    sources.delete(oldest);
  }
}

/** How [image] was captured, when it is known. */
export function captureSourceOf(image: string): UploadCapture | undefined {
  return sources.get(image);
}

/** The upload options that say how [image] was captured. */
export function captureUploadOptions(image: string): UploadOptions {
  const capture = captureSourceOf(image);
  return capture ? { capture } : {};
}

/** Test hook: forgets every source. */
export function resetCaptureSources(): void {
  sources.clear();
}
