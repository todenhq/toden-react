// Sandbox sample documents: the server's own invented, SPECIMEN-marked images a
// tester can pick in place of capturing or uploading a real document. Offered
// only where the server says the environment is Sandbox (`/config`), never
// from the key's prefix: a hosted page's token carries none.
//
// A picked sample becomes the input's photo like a capture. Its image is kept
// with the sample's id (by the image itself, as document-capture-source.ts
// keeps the capture source), so the upload sends the id instead of the bytes
// and the server stores its own copy. Nothing leaves the device.

import type { MediaUploadType, SampleDocument } from '../services/api';

export type { SampleDocument } from '../services/api';

/** PURE. Whether samples are offered in this server environment: Sandbox and Development (2026-12-11), never Production. */
export function sampleDocumentsOffered(environment: string | null | undefined): boolean {
  return environment === 'SANDBOX' || environment === 'DEVELOPMENT';
}

/** What a sample can stand in for on this screen. */
export interface SampleInput {
  type: MediaUploadType;
  /** The front of a passport: the passport page, not an ID card. */
  passport?: boolean;
  /**
   * The specific document asked for, by its key: a proof of address kind, a
   * supporting document's key (`signature` for one that can be drawn) or a
   * company document type. Only a sample the server lists as that document
   * fits; a document input that names none gets no sample.
   */
  document?: string;
  /**
   * Any of these documents, for an input that takes one of several: a company
   * document group, whose ticked documents are alternatives (2026-12-12).
   */
  documents?: readonly string[];
}

/**
 * PURE. The samples that fit this input. An ID side gets that side of that
 * kind of document. Any other input gets only the samples that ARE the
 * document it asks for (the server's `documents`), so an "Identity slip" is
 * never offered an employment letter (2026-12-11), and nothing at all when no
 * sample is that document or the server is too old to say.
 */
export function samplesForInput(samples: readonly SampleDocument[], input: SampleInput): SampleDocument[] {
  const usable = samples.filter((sample) => sample.mediaTypes.includes(input.type));
  if (input.type === 'document_front') return usable.filter((s) => s.kind === (input.passport ? 'passport' : 'id_front'));
  if (input.type === 'document_back') return usable.filter((s) => s.kind === 'id_back');
  const wanted = [...(input.document ? [input.document] : []), ...(input.documents ?? [])];
  if (wanted.length === 0) return [];
  return usable.filter((s) => wanted.some((key) => s.documents?.includes(key) === true));
}

/**
 * PURE. Which of a company document group's documents a picked sample is: the
 * first the group lists that the sample is, so the upload is filed as the
 * document it really is. Null when it is none of them.
 */
export function groupDocumentOf(sample: SampleDocument, groupDocuments: readonly string[]): string | null {
  return groupDocuments.find((key) => sample.documents?.includes(key) === true) ?? null;
}

/** The document key a sample signature is listed under. */
const SIGNATURE_DOCUMENT = 'signature';

/**
 * PURE. The document a supporting document slot asks a sample for: a slot that
 * can be signed on screen is a signature whatever the author keyed it, and any
 * other is its own key. (A draw-only slot takes strokes, so it shows no sample.)
 */
export function supportingSampleDocument(key: string, capture: string | undefined): string {
  return capture === 'draw' || capture === 'draw_or_upload' ? SIGNATURE_DOCUMENT : key;
}

/**
 * PURE. The back that goes with a picked front: the card's own back, which the
 * server names on the front (`backId`), so a front brings the same holder's
 * back. An older server names none, and then the first ID card back is used.
 */
export function backSampleFor(samples: readonly SampleDocument[], front: SampleDocument): SampleDocument | null {
  if (front.kind !== 'id_front') return null;
  const isBack = (s: SampleDocument) => s.kind === 'id_back' && s.mediaTypes.includes('document_back');
  const own = front.backId ? samples.find((s) => s.id === front.backId && isBack(s)) : undefined;
  return own ?? samples.find(isBack) ?? null;
}

/** PURE. Whether an ID type is a passport, whose sample is the passport page. */
export function isPassportIdType(idType: string | null | undefined): boolean {
  return !!idType && idType.toLowerCase().includes('passport');
}

/** Enough for every side and document a run can take. */
const KEPT = 16;
const sampleIds = new Map<string, string>();

/** Remembers that [image] is the server's sample [sampleId]. */
export function rememberSampleImage(image: string, sampleId: string): void {
  sampleIds.delete(image);
  sampleIds.set(image, sampleId);
  while (sampleIds.size > KEPT) {
    const oldest = sampleIds.keys().next().value;
    if (oldest === undefined) break;
    sampleIds.delete(oldest);
  }
}

/** The sample [image] is, when it is one. */
export function sampleIdOf(image: string): string | undefined {
  return sampleIds.get(image);
}

/** Test hook: forgets every sample. */
export function resetSampleImages(): void {
  sampleIds.clear();
}

/**
 * PURE. A sample's image address on the API this SDK talks to. The server
 * names it from its own configured public address, which can be one this
 * device cannot reach (a laptop that changed networks; user, 2026-12-11), so
 * only its path is kept and the SDK's own API base goes in front.
 */
export function sampleImageOnApi(imageUrl: string, apiBase: string): string {
  const path = imageUrl.match(/\/assets\/sample-documents\/[^?#]+/)?.[0];
  return path ? `${apiBase.replace(/\/+$/, '')}${path}` : imageUrl;
}

/** How long a sample's image may take before the pick gives up and says so. */
export const SAMPLE_IMAGE_TIMEOUT_MS = 15_000;

/** The sample's image as a data URL, the form every captured photo takes. Gives up after SAMPLE_IMAGE_TIMEOUT_MS, or when `signal` aborts. */
export async function loadSampleImage(sample: SampleDocument, signal?: AbortSignal): Promise<string> {
  const timeout = AbortSignal.timeout?.(SAMPLE_IMAGE_TIMEOUT_MS);
  const signals = [signal, timeout].filter((s): s is AbortSignal => Boolean(s));
  const combined = signals.length > 1 && 'any' in AbortSignal ? AbortSignal.any(signals) : signals[0];
  const res = await fetch(sample.imageUrl, combined ? { signal: combined } : undefined);
  if (!res.ok) throw new Error(`sample image ${res.status}`);
  const blob = await res.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('sample image unreadable'));
    reader.readAsDataURL(blob);
  });
}

/** PURE. A sample's data URL as a File, for the inputs that keep the picked file to preview it. */
export function sampleImageFile(image: string, sampleId: string): File {
  const [header, data = ''] = image.split(',');
  const mime = header?.match(/:(.*?);/)?.[1] ?? 'image/jpeg';
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], `${sampleId}.jpg`, { type: mime });
}
