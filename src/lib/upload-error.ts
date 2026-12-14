// ---------------------------------------------------------------------------
// Why an upload failed, as one of a small closed set of kinds, and what the
// upload error sheet (components/UploadErrorSheet.tsx) says and offers for it.
//
// A failed upload used to end on a line under a card, a banner on the review,
// or a preview that said "Try again" with no reason, so an applicant who lost
// their signal saw nothing they could act on (user, 2026-12-12). Every upload
// path now opens the sheet with the kind as its title and what to do as its
// line.
//
// Free of React so the rules can be tested. The same kinds, order and keys as
// the React Native SDK's lib/uploadError.ts and the Flutter SDK's
// config/upload_error.dart.
// ---------------------------------------------------------------------------

/** The closed set of reasons an upload failed. */
export type UploadErrorKind = 'offline' | 'timeout' | 'tooLarge' | 'fileType' | 'server' | 'other';

/** A failed upload, classified: what the sheet's title and line say. */
export interface UploadErrorInfo {
  kind: UploadErrorKind;
  titleKey: string;
  messageKey: string;
  /** The server's own sentence, for a refusal we have no better words for; else null. */
  serverMessage: string | null;
}

/** How long one upload may take before it is given up as too slow. */
export const UPLOAD_TIMEOUT_MS = 120_000;

/** An upload that took longer than UPLOAD_TIMEOUT_MS (services/api.ts). */
export class UploadTimeoutError extends Error {
  constructor() {
    super('The upload took too long');
    this.name = 'UploadTimeoutError';
  }
}

/** An upload not sent because the browser reports no connection (services/api.ts). */
export class UploadOfflineError extends Error {
  constructor() {
    super('No internet connection');
    this.name = 'UploadOfflineError';
  }
}

/** The locked-PDF refusal's code (lib/upload-refusal.ts), said in our own words. */
const PDF_PASSWORD_PROTECTED = 'pdf_password_protected';

/** The longest server sentence the sheet shows as its line. */
const MAX_SERVER_MESSAGE = 240;

/** Each kind's title and line (i18n/groups/uploadError.ts), written out so a search finds them. */
const KEYS: Readonly<Record<UploadErrorKind, { titleKey: string; messageKey: string }>> = {
  offline: { titleKey: 'uploadError.offline.title', messageKey: 'uploadError.offline.body' },
  timeout: { titleKey: 'uploadError.timeout.title', messageKey: 'uploadError.timeout.body' },
  tooLarge: { titleKey: 'uploadError.tooLarge.title', messageKey: 'uploadError.tooLarge.body' },
  fileType: { titleKey: 'uploadError.fileType.title', messageKey: 'uploadError.fileType.body' },
  server: { titleKey: 'uploadError.server.title', messageKey: 'uploadError.server.body' },
  other: { titleKey: 'uploadError.other.title', messageKey: 'uploadError.other.body' },
};

function info(kind: UploadErrorKind, overrides: Partial<UploadErrorInfo> = {}): UploadErrorInfo {
  return { kind, ...KEYS[kind], serverMessage: null, ...overrides };
}

/** The HTTP status of an API refusal, or null for anything that never got an answer. */
function statusOf(error: unknown): number | null {
  const status = (error as { statusCode?: unknown } | null)?.statusCode;
  return typeof status === 'number' ? status : null;
}

function nameOf(error: unknown): string {
  const name = (error as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? name : '';
}

function messageOf(error: unknown): string {
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === 'string' ? message : '';
}

/** The server's message when it reads as a sentence an applicant can be shown. */
function sentence(message: string): string | null {
  const text = message.trim();
  if (!text.includes(' ') || text.length > MAX_SERVER_MESSAGE) return null;
  if (/^request failed with status/i.test(text)) return null;
  return text;
}

/** True when the browser reports it has no connection (`navigator.onLine`). */
export function browserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/**
 * Classifies a failed upload. `offline` is the device's own report that it
 * has no connection (the browser's `navigator.onLine`).
 */
export function classifyUploadError(error: unknown, opts: { offline?: boolean } = {}): UploadErrorInfo {
  if (opts.offline || error instanceof UploadOfflineError) return info('offline');
  const status = statusOf(error);
  const name = nameOf(error);
  if (error instanceof UploadTimeoutError || name === 'UploadTimeoutError' || name === 'TimeoutError' || name === 'AbortError') {
    return info('timeout');
  }
  if (status === 408 || status === 504) return info('timeout');
  // fetch rejects with a TypeError when there is no answer at all: offline,
  // DNS, the connection refused. A status of 0 is the same.
  if (status === null ? error instanceof TypeError : status === 0) return info('offline');
  const code = (error as { body?: { code?: unknown } } | null)?.body?.code;
  if (code === PDF_PASSWORD_PROTECTED) return info('fileType', { messageKey: 'general.error.pdfPasswordProtected' });
  const raw = messageOf(error).toLowerCase();
  if (status === 413 || raw.includes('too large')) return info('tooLarge');
  if (status === 415 || raw.includes('mimetype') || raw.includes('mime type') || raw.includes('unsupported')) {
    return info('fileType');
  }
  if (status !== null && status >= 500) return info('server');
  const serverMessage = status !== null && status >= 400 ? sentence(messageOf(error)) : null;
  return info('other', { serverMessage });
}

/**
 * The same failure with a step's own line for some kinds: the selfie says
 * "Your selfie could not be sent" where a document says "Your document has
 * not been sent". A server sentence, when there is one, still wins.
 */
export function withMessageKeys(
  info: UploadErrorInfo,
  messageKeys: Partial<Record<UploadErrorKind, string>> | undefined,
): UploadErrorInfo {
  const own = messageKeys?.[info.kind];
  return own && !info.serverMessage ? { ...info, messageKey: own } : info;
}

/** The selfie's line where the document wording would say "document" (presence.upload.failed). */
export const SELFIE_UPLOAD_MESSAGE_KEYS: Partial<Record<UploadErrorKind, string>> = {
  offline: 'presence.upload.failed',
  timeout: 'presence.upload.failed',
  other: 'presence.upload.failed',
};

/** Whether the problem is the file itself, so the sheet offers another one. */
export function uploadErrorSuggestsAnotherFile(kind: UploadErrorKind): boolean {
  return kind === 'tooLarge' || kind === 'fileType';
}

/** What a step hands the sheet: the same upload again, and where to pick another file. */
export interface UploadErrorActions {
  /** Sends the same file again. */
  retry: () => void;
  /** Opens the step's own file choice; left out where the step has none. */
  chooseAnother?: () => void;
  /** The step's own line for some kinds (withMessageKeys), e.g. the selfie's. */
  messageKeys?: Partial<Record<UploadErrorKind, string>>;
}

/** The sheet's state while it is up. */
export interface UploadErrorSheetState {
  info: UploadErrorInfo;
  actions: UploadErrorActions;
}

/** What the sheet draws for a state, with the text keys still to translate. */
export interface UploadErrorSheetView {
  kind: UploadErrorKind;
  titleKey: string;
  /** The server's sentence when it has one, else null (read messageKey). */
  message: string | null;
  messageKey: string;
  primaryKey: 'uploadError.retry';
  /** Close, or Choose another file when the file is the problem and the step can pick one. */
  secondary: 'close' | 'chooseAnother';
  secondaryKey: 'uploadError.close' | 'uploadError.chooseAnother';
}

export function uploadErrorSheetView(state: UploadErrorSheetState): UploadErrorSheetView {
  const { info: failure, actions } = state;
  const another = uploadErrorSuggestsAnotherFile(failure.kind) && Boolean(actions.chooseAnother);
  return {
    kind: failure.kind,
    titleKey: failure.titleKey,
    message: failure.serverMessage,
    messageKey: failure.messageKey,
    primaryKey: 'uploadError.retry',
    secondary: another ? 'chooseAnother' : 'close',
    secondaryKey: another ? 'uploadError.chooseAnother' : 'uploadError.close',
  };
}

/**
 * The sheet's behaviour, free of React: `show` opens it for a failure (as
 * the no-connection kind while the browser reports it is offline), `retry`
 * and `chooseAnother` close it and then run the step's action, `close` only
 * closes it. Nothing else in the step changes: its file, its preview and a
 * photo still waiting to save all stay as they were.
 */
export function createUploadErrorSheet(
  onChange: (state: UploadErrorSheetState | null) => void,
  isOffline: () => boolean = browserOffline,
) {
  let state: UploadErrorSheetState | null = null;
  const set = (next: UploadErrorSheetState | null) => {
    state = next;
    onChange(next);
  };
  return {
    show(error: unknown, actions: UploadErrorActions): void {
      set({ info: withMessageKeys(classifyUploadError(error, { offline: isOffline() }), actions.messageKeys), actions });
    },
    retry(): void {
      const current = state;
      if (!current) return;
      set(null);
      current.actions.retry();
    },
    chooseAnother(): void {
      const current = state;
      if (!current) return;
      set(null);
      current.actions.chooseAnother?.();
    },
    close(): void {
      if (state) set(null);
    },
    get state(): UploadErrorSheetState | null {
      return state;
    },
  };
}

export type UploadErrorSheetController = ReturnType<typeof createUploadErrorSheet>;
