// Reading the server's capture check into what the applicant is asked to fix.
//
// After a document is uploaded, `POST /api/v1/document-capture/check` says
// whether the verification can read it: the whole document in the frame, a face
// on the printed photo, a barcode that decodes. `false` means a detector looked and found nothing, which is worth
// a retake; `null` means it was not checked or could not look, which is not. A
// face or barcode detector can miss, so the applicant can continue past those.
// Not past a cut-off document (user decision 2026-11-21): the server only says
// so when the document clearly runs off the photo, and the verification then
// fails it (`document_cut_off`), so continuing would only spend the attempt.
//
// Mirrored word for word by the React Native (`lib/documentCaptureCheck.ts`) and
// Flutter (`config/document_capture_check.dart`) SDKs. Pure; unit-tested.
// The words live in the text catalogue (`uploadDocument.check.*`), so a
// workflow can replace them; pass the flow's `t` to get its copy.

import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

export type CaptureSide = 'front' | 'back';

export interface DocumentCaptureCheckResult {
  side: CaptureSide;
  face: boolean | null;
  barcode: boolean | null;
  /** All four corners inside the photo. Absent from servers that do not check it. */
  complete?: boolean | null;
  /**
   * Issued by the selected country: false when the document's machine-readable
   * zone names another one. The server never says which. Absent from older servers.
   */
  country?: boolean | null;
}

export type CaptureProblemKind = 'wrong_country' | 'not_complete' | 'no_face' | 'no_barcode';

export interface CaptureProblem {
  side: CaptureSide;
  kind: CaptureProblemKind;
}

/** The English defaults; the screen reads `uploadDocument.check.title` and `common.continueAnyway`. */
export const CAPTURE_CHECK_TITLE = 'Check your photos';
export const CAPTURE_CHECK_CONTINUE_ANYWAY = 'Continue anyway';

const MESSAGE_KEYS: Record<CaptureProblemKind, string> = {
  wrong_country: 'uploadDocument.check.wrongCountry',
  not_complete: 'uploadDocument.check.notComplete',
  no_face: 'uploadDocument.check.noFace',
  no_barcode: 'uploadDocument.check.noBarcode',
};

/**
 * What to fix, front before back and, within a side, a cut-off document before
 * the face and the barcode: a photo missing part of the ID is usually why the
 * others failed, and one retake fixes all three.
 */
export function captureCheckProblems(results: Array<DocumentCaptureCheckResult | null>): CaptureProblem[] {
  const problems: CaptureProblem[] = [];
  // A document from another country first, whichever side said so: no retake of
  // the same document can fix it (2026-11-27).
  for (const side of ['front', 'back'] as const) {
    if (results.some((r) => r?.side === side && r.country === false)) problems.push({ side, kind: 'wrong_country' });
  }
  for (const side of ['front', 'back'] as const) {
    for (const result of results) {
      if (!result || result.side !== side) continue;
      if (result.complete === false) problems.push({ side, kind: 'not_complete' });
      if (result.face === false) problems.push({ side, kind: 'no_face' });
      if (result.barcode === false) problems.push({ side, kind: 'no_barcode' });
    }
  }
  return problems;
}

/**
 * Whether the applicant may go on with the photos as they are. Never with a
 * cut-off document or one from another country: the verification refuses both.
 */
export function canContinueAnyway(problems: CaptureProblem[]): boolean {
  return !problems.some((p) => p.kind === 'not_complete' || p.kind === 'wrong_country');
}

/** Whether the document is from another country than the one selected. */
export function hasWrongCountry(problems: CaptureProblem[]): boolean {
  return problems.some((p) => p.kind === 'wrong_country');
}

/** `country` is the selected country's name, for the wrong-country sentence. */
export function captureProblemMessage(kind: CaptureProblemKind, t: TextFn = defaultText, country = ''): string {
  return t(MESSAGE_KEYS[kind], kind === 'wrong_country' ? { country } : undefined);
}

/** One sentence per kind of problem, in the order found. */
export function captureProblemMessages(problems: CaptureProblem[], t: TextFn = defaultText, country = ''): string[] {
  return [...new Set(problems.map((p) => p.kind))].map((kind) => captureProblemMessage(kind, t, country));
}

/** The sides to offer a retake for, front first. */
export function captureProblemSides(problems: CaptureProblem[]): CaptureSide[] {
  return (['front', 'back'] as const).filter((side) => problems.some((p) => p.side === side));
}

/** A photo picked from the device is replaced, not retaken. */
export function captureRetakeLabel(side: CaptureSide, uploadOnly: boolean, t: TextFn = defaultText): string {
  return t(retakeLabelKey(side, uploadOnly));
}

/** The catalogue key for retaking (or replacing) one side. */
export function retakeLabelKey(side: CaptureSide, uploadOnly: boolean): string {
  if (uploadOnly) return side === 'front' ? 'uploadDocument.replaceFront' : 'uploadDocument.replaceBack';
  return side === 'front' ? 'uploadDocument.retakeFront' : 'uploadDocument.retakeBack';
}
