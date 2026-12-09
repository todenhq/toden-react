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
// A document from another country (2026-12-01): the server now also names the
// country that issued it (`issuingCountry`, only beside `country: false`) and
// keeps its reading of the document, so the verification reuses it at no cost
// when the applicant switches to that country. The notice can then offer a
// one-tap switch that keeps the photos instead of sending them back to scan.
//
// The holder's nationality (2026-12-08): where the document names one other
// than its own country (a residence card held by a foreign national), the
// server says which (`nationality`), so the liveness voice can speak the
// holder's accent rather than the issuer's. Personal data: never logged or saved.
//
// Mirrored word for word by the React Native (`lib/documentCaptureCheck.ts`) and
// Flutter (`config/document_capture_check.dart`) SDKs. Pure; unit-tested.
// The words live in the text catalogue (`uploadDocument.check.*`), so a
// workflow can replace them; pass the flow's `t` to get its copy.

import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';
import { regionCountryName } from './regions';

export type CaptureSide = 'front' | 'back';

export interface DocumentCaptureCheckResult {
  side: CaptureSide;
  face: boolean | null;
  barcode: boolean | null;
  /** All four corners inside the photo. Absent from servers that do not check it. */
  complete?: boolean | null;
  /** Sharp enough to read: false when it is too blurry and must be taken again (2026-12-08). Absent from older servers. */
  sharp?: boolean | null;
  /**
   * Issued by the selected country: false when the document's machine-readable
   * zone names another one. Absent from older servers.
   */
  country?: boolean | null;
  /**
   * The country that issued the document (ISO-2), sent only beside
   * `country: false`. Absent from servers before 2026-12-01.
   */
  issuingCountry?: string | null;
  /**
   * What unlocks the document's chip, read from its zone with every check digit
   * valid (servers from 2026-12-01). Read with `chipAccessOf`, never trusted raw.
   */
  chipAccess?: unknown;
  /**
   * The holder's nationality (ISO-2), only where the document names one other
   * than its own country (servers from 2026-12-08). Read with `nationalityOf`,
   * never trusted raw. Personal data: never logged or saved.
   */
  nationality?: unknown;
}

/**
 * The chip's access key as the document's zone prints it: the number without
 * '<' fillers, the dates as YYMMDD. Personal data: never logged or saved.
 */
export interface DocumentChipAccess {
  documentNumber: string;
  dateOfBirth: string;
  dateOfExpiry: string;
}

export type CaptureProblemKind = 'wrong_country' | 'not_complete' | 'blurry' | 'no_face' | 'no_barcode';

export interface CaptureProblem {
  side: CaptureSide;
  kind: CaptureProblemKind;
  /** `wrong_country` only: the country that issued the document, when the server says. */
  issuingCountry?: string;
}

/** The English defaults; the screen reads `uploadDocument.check.title` and `common.continueAnyway`. */
export const CAPTURE_CHECK_TITLE = defaultText('uploadDocument.check.title');
export const CAPTURE_CHECK_CONTINUE_ANYWAY = defaultText('common.continueAnyway');

const MESSAGE_KEYS: Record<CaptureProblemKind, string> = {
  wrong_country: 'uploadDocument.check.wrongCountry',
  not_complete: 'uploadDocument.check.notComplete',
  blurry: 'uploadDocument.check.blurry',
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
  // the same document can fix it (2026-11-27). Both sides are one document, so
  // they carry the same issuer: the first one any side names.
  const issuer = results.map(issuingCountryOf).find((code) => code !== null) ?? null;
  for (const side of ['front', 'back'] as const) {
    if (results.some((r) => r?.side === side && r.country === false)) {
      problems.push({ side, kind: 'wrong_country', ...(issuer ? { issuingCountry: issuer } : {}) });
    }
  }
  for (const side of ['front', 'back'] as const) {
    for (const result of results) {
      if (!result || result.side !== side) continue;
      if (result.complete === false) problems.push({ side, kind: 'not_complete' });
      // Too blurry to read: the verification would fail on it (2026-12-08).
      if (result.sharp === false) problems.push({ side, kind: 'blurry' });
      if (result.face === false) problems.push({ side, kind: 'no_face' });
      if (result.barcode === false) problems.push({ side, kind: 'no_barcode' });
    }
  }
  return problems;
}

/**
 * Whether the applicant may go on with the photos as they are. Never with a
 * cut-off or blurry document or one from another country: the verification refuses both.
 */
export function canContinueAnyway(problems: CaptureProblem[]): boolean {
  return !problems.some((p) => p.kind === 'not_complete' || p.kind === 'blurry' || p.kind === 'wrong_country');
}

/** Whether the document is from another country than the one selected. */
export function hasWrongCountry(problems: CaptureProblem[]): boolean {
  return problems.some((p) => p.kind === 'wrong_country');
}

/**
 * The issuing country one result names, as an upper-case ISO-2 code. Only beside
 * `country: false`: an issuer on any other answer is not a problem to act on, and
 * anything that is not two letters is not a country the flow could switch to.
 */
export function issuingCountryOf(result: DocumentCaptureCheckResult | null): string | null {
  if (!result || result.country !== false || typeof result.issuingCountry !== 'string') return null;
  const code = result.issuingCountry.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

/**
 * The chip's access key one answer carries, or null unless every field is well
 * formed: an alphanumeric document number (upper-cased, may run past nine
 * characters) and two six-digit dates. Mirrors the mobile SDKs' parse.
 *
 * The web SDK reads no chip (browsers cannot speak ISO-DEP), so nothing here
 * holds the key: the parse exists so the three SDKs read the answer alike.
 */
export function chipAccessOf(result: DocumentCaptureCheckResult | null): DocumentChipAccess | null {
  const value = result?.chipAccess;
  if (!value || typeof value !== 'object') return null;
  const { documentNumber, dateOfBirth, dateOfExpiry } = value as Record<string, unknown>;
  if (typeof documentNumber !== 'string' || typeof dateOfBirth !== 'string' || typeof dateOfExpiry !== 'string') {
    return null;
  }
  const number = documentNumber.trim().toUpperCase();
  if (!/^[A-Z0-9]{1,20}$/.test(number)) return null;
  if (!/^\d{6}$/.test(dateOfBirth) || !/^\d{6}$/.test(dateOfExpiry)) return null;
  return { documentNumber: number, dateOfBirth, dateOfExpiry };
}

/** The first usable chip access key among the answers, usually the front's. */
export function firstChipAccess(results: Array<DocumentCaptureCheckResult | null>): DocumentChipAccess | null {
  for (const result of results) {
    const access = chipAccessOf(result);
    if (access) return access;
  }
  return null;
}

/**
 * The holder's nationality one answer names, as an upper-case ISO-2 code, or
 * null: anything that is not two letters (a demonym, a three-letter code) is
 * not a country a voice can be matched to. Mirrors the mobile SDKs' parse.
 */
export function nationalityOf(result: DocumentCaptureCheckResult | null): string | null {
  const code = result?.nationality;
  return typeof code === 'string' && /^[A-Za-z]{2}$/.test(code) ? code.toUpperCase() : null;
}

/**
 * The holder's nationality from a capture check's answers (any side), or null
 * when none named one: where it is not the document's own country, the
 * liveness voice follows it (kyc-core docs/VOICE_GUIDANCE.md, "Who speaks").
 */
export function holderNationality(results: Array<DocumentCaptureCheckResult | null>): string | null {
  for (const result of results) {
    const code = nationalityOf(result);
    if (code) return code;
  }
  return null;
}

/** The country that issued a document from another country, when the server named it. */
export function wrongCountryIssuer(problems: CaptureProblem[]): string | null {
  return problems.find((p) => p.kind === 'wrong_country' && p.issuingCountry)?.issuingCountry ?? null;
}

/** What the flow offers, for deciding whether the document's own country can be switched to. */
export interface DocumentCountrySwitchInput {
  /** The country that issued the document (`wrongCountryIssuer`). */
  issuer: string | null;
  /** The ID type the photos are of. */
  idType: string | null;
  /** The countries the country picker offers; empty when the country cannot change. */
  countryOptions: string[];
  /** The flow's per-country entries, whose `idTypes` pin what a country offers. */
  countries?: Array<{ country: string; idTypes?: string[] }>;
  /** The flow's own list, which a country without a list of its own falls back to. */
  rootIdTypes?: string[];
  /** The server's granted ID types, one row per country and type. */
  serverIdTypes: Array<{ country: string; idType: string }>;
  /** A multi-ID run: its slots belong to the picked country, so it never switches in place. */
  multiId: boolean;
}

/**
 * Whether the applicant can switch to the country that issued the document and
 * keep the photos: that country is one the picker offers, the same ID type is
 * offered there (granted by the server and inside any list the flow pins for it,
 * the rule the ID-type picker applies), and this is not a multi-ID run.
 */
export function canSwitchDocumentCountry(input: DocumentCountrySwitchInput): boolean {
  const { issuer, idType } = input;
  if (!issuer || !idType || input.multiId) return false;
  if (!issuerIsOffered(issuer, input.countryOptions)) return false;
  const granted = input.serverIdTypes.some((row) => row.country.toUpperCase() === issuer && row.idType === idType);
  if (!granted) return false;
  // An empty pinned list means "everything granted", as the server reads it.
  const nonEmpty = (ids: string[] | undefined) => (ids && ids.length > 0 ? ids : undefined);
  const own = input.countries?.find((c) => c.country.toUpperCase() === issuer)?.idTypes;
  const pinned = nonEmpty(own) ?? nonEmpty(input.rootIdTypes);
  return !pinned || pinned.includes(idType);
}

/** Whether the country picker offers the issuing country at all. */
export function issuerIsOffered(issuer: string | null, countryOptions: string[]): boolean {
  return !!issuer && countryOptions.some((code) => code.toUpperCase() === issuer);
}

/** The word for the document inside a sentence ("This passport is from Ghana"). */
export function captureDocumentNounKey(idType: string | null): string {
  if (idType === 'passport') return 'uploadDocument.check.doc.passport';
  if (idType === 'drivers-license') return 'uploadDocument.check.doc.driversLicence';
  return 'uploadDocument.check.doc.id';
}

export interface WrongCountryCopy {
  title: string;
  /**
   * "You chose Nigeria.", when the issuer is known. The web sheet shows the
   * chosen country in its comparison instead (`wrongCountryComparison`).
   */
  subtitle: string | null;
  body: string;
}

/**
 * The words of the wrong-country notice. With the issuer named it says which
 * country the document is from and what can be done about it: switch to it,
 * or, when the flow does not offer it, use a document from the picked country.
 * An older server names no issuer, so the notice can only point at the picked one.
 */
export function wrongCountryCopy(
  input: {
    issuer: string | null;
    picked: string;
    idType: string | null;
    canSwitch: boolean;
    /** The issuing country is one the picker offers (the ID type may still not be). */
    issuerOffered: boolean;
    /** The flow lets the applicant choose another country. */
    canChangeCountry: boolean;
  },
  t: TextFn = defaultText,
  countryName: (code: string) => string = regionCountryName,
): WrongCountryCopy {
  const picked = input.picked ? countryName(input.picked) : '';
  const fallback = t(
    input.canChangeCountry ? 'uploadDocument.check.issuedIn.useOrChoose' : 'uploadDocument.check.issuedIn.useOnly',
    { picked },
  );
  if (!input.issuer) {
    return { title: t('uploadDocument.check.issuedIn.unknownTitle', { picked }), subtitle: null, body: fallback };
  }
  const country = countryName(input.issuer);
  const doc = t(captureDocumentNounKey(input.idType));
  const body =
    input.canSwitch ? t('uploadDocument.check.issuedIn.switchBody', { country, doc })
    : !input.issuerOffered ? t('uploadDocument.check.issuedIn.notOffered', { country, picked })
    : fallback;
  return {
    title: t('uploadDocument.check.issuedIn.title', { country, doc }),
    subtitle: t('uploadDocument.check.issuedIn.picked', { picked }),
    body,
  };
}

/** One half of the sheet's comparison: a country, the caption over it and its name. */
export interface WrongCountrySide {
  code: string;
  /** "You chose", or "Your passport". */
  caption: string;
  name: string;
}

/**
 * The two countries side by side in the wrong-country sheet: the one chosen and
 * the one the document is from. Only when the server names the issuer (and a
 * country was chosen): without both halves there is nothing to compare.
 */
export function wrongCountryComparison(
  input: { issuer: string | null; picked: string; idType: string | null },
  t: TextFn = defaultText,
  countryName: (code: string) => string = regionCountryName,
): { picked: WrongCountrySide; document: WrongCountrySide } | null {
  if (!input.issuer || !input.picked) return null;
  const doc = t(captureDocumentNounKey(input.idType));
  return {
    picked: { code: input.picked, caption: t('uploadDocument.check.youChose'), name: countryName(input.picked) },
    document: { code: input.issuer, caption: t('uploadDocument.check.yourDoc', { doc }), name: countryName(input.issuer) },
  };
}

/**
 * What the review footer shows for the check's answer (user request 2026-12-01).
 * A document from another country opens a sheet over the review, every time a
 * check finds one; put away without an action, it leaves a one-line reminder in
 * place of Continue that reopens it. The reminder is the footer under the open
 * sheet too, so closing it moves nothing. Any other problem (cut off, no face,
 * no barcode) keeps the inline notice; beside a wrong country it waits for the
 * switch, which raises it on its own.
 */
export type CaptureFooter =
  | { kind: 'continue' }
  | { kind: 'notice' }
  | { kind: 'wrong_country'; sheetOpen: boolean };

export function captureFooter(problems: CaptureProblem[], sheetDismissed: boolean): CaptureFooter {
  if (hasWrongCountry(problems)) return { kind: 'wrong_country', sheetOpen: !sheetDismissed };
  return problems.length > 0 ? { kind: 'notice' } : { kind: 'continue' };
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
