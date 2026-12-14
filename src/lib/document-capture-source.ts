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
import type { FileMetadataValues } from './file-metadata';
import { sampleIdOf } from './sample-documents';

/** Enough for both sides of every ID a multi-ID run takes, and their retakes. */
const KEPT = 16;

const sources = new Map<string, UploadCapture>();
/** The original's own details, read before it was cropped and compressed (lib/file-metadata). */
const details = new Map<string, FileMetadataValues | null>();

function keep<T>(map: Map<string, T>, image: string, value: T): void {
  map.delete(image);
  map.set(image, value);
  while (map.size > KEPT) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

/**
 * Remembers how [image] was captured, and the details of the original it was
 * made from (a picked file's, read before compression; a camera's at the
 * moment it took the photo). Null details send none.
 */
export function rememberCaptureSource(image: string, source: UploadCapture, fileMetadata: FileMetadataValues | null = null): void {
  keep(sources, image, source);
  keep(details, image, fileMetadata);
}

/** How [image] was captured, when it is known. */
export function captureSourceOf(image: string): UploadCapture | undefined {
  return sources.get(image);
}

/**
 * The upload options that say how [image] was captured. A Sandbox sample
 * (lib/sample-documents.ts) is named by its id instead, so it is never sent.
 */
export function captureUploadOptions(image: string): UploadOptions {
  const sampleId = sampleIdOf(image);
  if (sampleId) return { sampleId };
  const capture = captureSourceOf(image);
  if (!capture) return {};
  return { capture, fileMetadata: details.get(image) ?? null };
}

/** Test hook: forgets every source. */
export function resetCaptureSources(): void {
  sources.clear();
  details.clear();
}
