// node:fs / node:path are declared in node-builtins.d.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../i18n', () => ({ useText: () => (key: string) => key }));

import { createVerificationApi, VerificationApiError } from '../services/api';
import {
  classifyUploadError,
  createUploadErrorSheet,
  UPLOAD_TIMEOUT_MS,
  UploadOfflineError,
  UploadTimeoutError,
  uploadErrorSheetView,
  uploadErrorSuggestsAnotherFile,
  SELFIE_UPLOAD_MESSAGE_KEYS,
  withMessageKeys,
  type UploadErrorSheetState,
} from '../lib/upload-error';
import { AddressPhotoSendError, uploadAddressPhoto } from '../steps/address-helpers';
import { mapToVerificationError } from '../lib/errors';
import { savePhoto, type PhotoSaveStatus } from '../lib/photo-save';
import { DEFAULT_TEXTS } from '../i18n/catalogue';
import { UploadErrorSheetBody } from './UploadErrorSheet';

// An upload lost to a dropped connection showed nothing the applicant could
// act on (user, 2026-12-12). Every upload path now opens the upload error
// sheet: the kind as its title, what to do as its line, Try again for the same
// file, and Close (or Choose another file when the file is the problem).

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const api = () => createVerificationApi('https://core.example.test', 'pk_test_example');
const photo = () => new File([new Uint8Array([0xff, 0xd8, 0xff])], 'proof.jpg', { type: 'image/jpeg' });
const refused = (status: number, message: string, body: Record<string, unknown> = {}) =>
  new VerificationApiError(message, status, undefined, body);

describe('classifyUploadError', () => {
  it('reads the browser being offline first, whatever the error', () => {
    expect(classifyUploadError(refused(500, 'boom'), { offline: true }).kind).toBe('offline');
    expect(classifyUploadError(new UploadOfflineError()).kind).toBe('offline');
  });

  it('reads no answer at all as no connection', () => {
    expect(classifyUploadError(new TypeError('Failed to fetch')).kind).toBe('offline');
    expect(classifyUploadError(refused(0, 'Network error')).kind).toBe('offline');
  });

  it('reads a stalled upload, 408 and 504 as too slow', () => {
    expect(classifyUploadError(new UploadTimeoutError()).kind).toBe('timeout');
    expect(classifyUploadError(new DOMException('timed out', 'TimeoutError')).kind).toBe('timeout');
    expect(classifyUploadError(refused(408, 'Request Timeout')).kind).toBe('timeout');
    expect(classifyUploadError(refused(504, 'Gateway Timeout')).kind).toBe('timeout');
  });

  it("reads 413 and the server's size refusal as too large", () => {
    expect(classifyUploadError(refused(413, 'Payload Too Large')).kind).toBe('tooLarge');
    expect(classifyUploadError(refused(400, 'File too large (max 25MB)')).kind).toBe('tooLarge');
  });

  it("reads 415 and the server's type refusals as an unsupported type", () => {
    expect(classifyUploadError(refused(415, 'Unsupported Media Type')).kind).toBe('fileType');
    expect(classifyUploadError(refused(400, 'mimeType one of image/jpeg, image/png')).kind).toBe('fileType');
    expect(classifyUploadError(refused(400, 'Invalid MIME type for selfie. Allowed: JPEG.')).kind).toBe('fileType');
  });

  it('says a locked PDF in its own words, as an unsupported file', () => {
    const info = classifyUploadError(refused(400, 'This PDF is locked', { code: 'pdf_password_protected' }));
    expect(info.kind).toBe('fileType');
    expect(info.messageKey).toBe('general.error.pdfPasswordProtected');
  });

  it('reads 5xx as the server, after the timeouts', () => {
    expect(classifyUploadError(refused(500, 'upload_failed')).kind).toBe('server');
    expect(classifyUploadError(refused(503, 'storage_unavailable')).kind).toBe('server');
  });

  it("keeps the server's sentence for any other refusal, never a code", () => {
    expect(classifyUploadError(refused(422, 'This sample cannot be used here.'))).toEqual({
      kind: 'other',
      titleKey: 'uploadError.other.title',
      messageKey: 'uploadError.other.body',
      serverMessage: 'This sample cannot be used here.',
    });
    expect(classifyUploadError(refused(400, 'file_is_required')).serverMessage).toBeNull();
    expect(classifyUploadError(refused(400, 'Request failed with status 400')).serverMessage).toBeNull();
    expect(classifyUploadError(new Error('something odd')).serverMessage).toBeNull();
  });

  it('offers another file only when the file is the problem', () => {
    expect(uploadErrorSuggestsAnotherFile('tooLarge')).toBe(true);
    expect(uploadErrorSuggestsAnotherFile('fileType')).toBe(true);
    for (const kind of ['offline', 'timeout', 'server', 'other'] as const) {
      expect(uploadErrorSuggestsAnotherFile(kind)).toBe(false);
    }
  });

  it("takes a step's own line for some kinds, never over a server sentence", () => {
    const offline = withMessageKeys(classifyUploadError(new TypeError('x')), SELFIE_UPLOAD_MESSAGE_KEYS);
    expect(offline).toMatchObject({ kind: 'offline', titleKey: 'uploadError.offline.title', messageKey: 'presence.upload.failed' });
    expect(withMessageKeys(classifyUploadError(refused(500, 'boom')), SELFIE_UPLOAD_MESSAGE_KEYS).messageKey).toBe('uploadError.server.body');
    const sentence = withMessageKeys(classifyUploadError(refused(422, 'This sample cannot be used here.')), SELFIE_UPLOAD_MESSAGE_KEYS);
    expect(sentence.serverMessage).toBe('This sample cannot be used here.');
    let shown: UploadErrorSheetState | null = null;
    createUploadErrorSheet((state) => (shown = state), () => false).show(new TypeError('x'), {
      retry: () => undefined,
      messageKeys: SELFIE_UPLOAD_MESSAGE_KEYS,
    });
    expect(shown!.info.messageKey).toBe('presence.upload.failed');
  });

  it('has English for every key, UK spelling and no em dashes', () => {
    const keys = Object.keys(DEFAULT_TEXTS).filter((k) => k.startsWith('uploadError.'));
    expect(keys).toHaveLength(15);
    for (const key of keys) expect(DEFAULT_TEXTS[key]).not.toContain('—');
    expect(DEFAULT_TEXTS['uploadError.offline.body']).toBe(
      'Check your connection and try again. Your document has not been sent.',
    );
  });
});

describe('a failed send opens the sheet', () => {
  it('a network failure on the upload opens No internet connection, and Try again sends the same file', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(new Response(JSON.stringify({ mediaId: 'media_1' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const client = api();
    const file = photo();
    let shown: UploadErrorSheetState | null = null;
    const sheet = createUploadErrorSheet((state) => (shown = state), () => false);
    const send = () =>
      client.upload(file, 'proof_of_address', { capture: 'upload' }).catch((err: unknown) => {
        sheet.show(err, { retry: () => void send() });
        return null;
      });

    expect(await send()).toBeNull();
    expect(shown!.info.titleKey).toBe('uploadError.offline.title');
    expect(shown!.info.messageKey).toBe('uploadError.offline.body');

    sheet.retry();
    expect(shown).toBeNull();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const sent = fetchMock.mock.calls.map(([, init]) => (init as RequestInit).body as FormData);
    const [first, second] = sent.map((form) => form.get('file') as File);
    expect(second!.name).toBe(first!.name);
    expect(second!.size).toBe(file.size);
  });

  it('sends nothing while the browser is offline, and says so at once', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('navigator', { onLine: false });
    const err = await api().upload(photo(), 'supporting_document').catch((e: unknown) => e);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(classifyUploadError(err).kind).toBe('offline');
    // The browser's own report decides, even for an answer that did come.
    let shown: UploadErrorSheetState | null = null;
    createUploadErrorSheet((state) => (shown = state)).show(refused(500, 'boom'), { retry: () => undefined });
    expect(shown!.info.kind).toBe('offline');
  });

  it('gives up a stalled upload as too slow, never a spinner for ever', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
      ),
    );
    const pending = api().upload(photo(), 'business_document').catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(UPLOAD_TIMEOUT_MS);
    const err = await pending;
    expect(err).toBeInstanceOf(UploadTimeoutError);
    expect(classifyUploadError(err).kind).toBe('timeout');
  });

  it('a signature that did not save opens the sheet, and Try again sends the same drawing', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);
    const client = api();
    const drawing = { width: 300, height: 120, strokes: [[{ x: 1, y: 2 }, { x: 30, y: 40 }]] };
    let shown: UploadErrorSheetState | null = null;
    const sheet = createUploadErrorSheet((state) => (shown = state), () => false);
    const sign = () =>
      client.uploadSignature(drawing as never).catch((err: unknown) => sheet.show(err, { retry: () => void sign() }));
    await sign();
    expect(shown!.info.kind).toBe('offline');
    sheet.retry();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const bodies = fetchMock.mock.calls.map(([, init]) => (init as RequestInit).body);
    expect(bodies[1]).toBe(bodies[0]);
  });

  it('a camera photo that did not save shows failed with the sheet; Try again saves it again', async () => {
    const statuses: Array<PhotoSaveStatus | null> = [];
    let shown: UploadErrorSheetState | null = null;
    const sheet = createUploadErrorSheet((state) => (shown = state), () => false);
    const sends: File[] = [];
    const file = photo();
    let fail = true;
    // The steps' upload: catches, opens the sheet with the photo's own retry, answers false.
    const upload = async (taken: File, retry: () => void) => {
      sends.push(taken);
      if (!fail) return true;
      sheet.show(new TypeError('Failed to fetch'), { retry });
      return false;
    };
    const start = (): Promise<boolean> => savePhoto(() => upload(file, () => void start()), (s) => statuses.push(s));

    await start();
    expect(statuses).toEqual(['saving', 'failed']);
    expect(shown!.info.kind).toBe('offline');

    fail = false;
    sheet.retry();
    await vi.waitFor(() => expect(statuses).toEqual(['saving', 'failed', 'saving', null]));
    expect(sends).toEqual([file, file]);
  });

  it('closing changes nothing else: no send, no pick', () => {
    const retry = vi.fn();
    const chooseAnother = vi.fn();
    let shown: UploadErrorSheetState | null = null;
    const sheet = createUploadErrorSheet((state) => (shown = state), () => false);
    sheet.show(refused(413, 'Payload Too Large'), { retry, chooseAnother });
    sheet.close();
    expect(shown).toBeNull();
    expect(retry).not.toHaveBeenCalled();
    expect(chooseAnother).not.toHaveBeenCalled();
  });

  it('Choose another file closes the sheet and opens the step’s own choice', () => {
    const chooseAnother = vi.fn();
    const sheet = createUploadErrorSheet(() => undefined, () => false);
    sheet.show(refused(415, 'Unsupported Media Type'), { retry: () => undefined, chooseAnother });
    sheet.chooseAnother();
    expect(chooseAnother).toHaveBeenCalledTimes(1);
    expect(sheet.state).toBeNull();
  });

  it('an entrance photo that did not reach us carries the send error, and Try again sends the same photo', async () => {
    const upload = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce('media_2');
    const file = photo();
    let shown: UploadErrorSheetState | null = null;
    const sheet = createUploadErrorSheet((state) => (shown = state), () => false);
    const pick = () =>
      uploadAddressPhoto({ upload }, file, 'camera', (k) => k).catch((err: unknown) => {
        expect(err).toBeInstanceOf(AddressPhotoSendError);
        expect((err as Error).message).toBe('address.photo.error.upload');
        sheet.show((err as AddressPhotoSendError).sent, { retry: () => void pick() });
        return null;
      });
    expect(await pick()).toBeNull();
    expect(shown!.info.kind).toBe('offline');
    sheet.retry();
    await vi.waitFor(() => expect(upload).toHaveBeenCalledTimes(2));
    expect(upload.mock.calls[1]![0]).toBe(file);
  });

  it('maps an upload not sent, or given up, to the network error for onError', () => {
    expect(mapToVerificationError(new UploadOfflineError(), 'upload').code).toBe('network_error');
    expect(mapToVerificationError(new UploadTimeoutError(), 'upload').code).toBe('network_error');
  });
});

describe('the sheet', () => {
  const draw = (state: UploadErrorSheetState) =>
    renderToStaticMarkup(
      <DialogPrimitive.Root>
        <UploadErrorSheetBody state={state} onRetry={() => undefined} onSecondary={() => undefined} onClose={() => undefined} />
      </DialogPrimitive.Root>,
    );
  const state = (err: unknown, chooseAnother?: () => void): UploadErrorSheetState => ({
    info: classifyUploadError(err),
    actions: { retry: () => undefined, chooseAnother },
  });

  it('draws the error hero, the kind as its title, its line, Try again and Close', () => {
    const html = draw(state(new TypeError('Failed to fetch')));
    expect(html).toContain('data-kind="offline"');
    expect(html).toContain('data-icon="WifiOff"');
    expect(html).toContain('verification-error');
    expect(html).toContain('uploadError.offline.title');
    expect(html).toContain('uploadError.offline.body');
    expect(html.indexOf('uploadError.retry')).toBeLessThan(html.indexOf('data-upload-error="close"'));
  });

  it('offers Choose another file for a file the server will not take, when the step can pick one', () => {
    expect(draw(state(refused(413, 'Payload Too Large'), () => undefined))).toContain('uploadError.chooseAnother');
    expect(draw(state(refused(413, 'Payload Too Large')))).toContain('data-upload-error="close"');
    expect(uploadErrorSheetView(state(new TypeError('x'), () => undefined)).secondary).toBe('close');
  });

  it("shows the server's own sentence as the line for another refusal", () => {
    expect(draw(state(refused(422, 'This sample cannot be used here.')))).toContain('This sample cannot be used here.');
  });
});

// Every upload path opens the sheet from its failure, keeps the file, and
// retries through the same upload (a camera photo through its save).
describe('every upload path is wired', () => {
  const src = join(new URL('.', import.meta.url).pathname, '..');
  const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

  it('proof of address', () => {
    const code = read('steps/use-poa-upload.tsx');
    expect(code).toContain('uploadError.show(err, {');
    expect(code).toContain('retry ?? (() => void upload(file, capture, sampleId))');
    expect(code).toContain("upload(taken, 'camera', undefined, photo.retry)");
    expect(read('steps/ProofOfAddressStep.tsx')).toContain('{uploadErrorSheet}');
  });

  it('supporting documents and the signature', () => {
    const code = read('steps/SupportingDocumentsStep.tsx');
    expect(code).toContain('retry ?? (() => void pickRef.current(key, file, capture, sampleId))');
    expect(code).toContain("pickRef.current(key, taken, 'camera', undefined, photo.retry)");
    expect(code).toContain('uploadError.show(err, { retry: () => void signRef.current(key, drawing) })');
    expect(code).toContain('{uploadError.sheet}');
  });

  it('company documents', () => {
    const code = read('steps/business-documents/use-group-upload.ts');
    // A sample's Try again sends the same sample (2026-12-12).
    expect(code).toContain('retry ?? (() => void uploadRef.current(group, file, capture, undefined, sample))');
    expect(code).toContain("uploadRef.current(group, taken, 'camera', photo.retry)");
    expect(read('steps/BusinessDocumentsStep.tsx')).toContain('{docs.uploadErrorSheet}');
  });

  it('the address entrance photo', () => {
    const flow = read('steps/address/use-address-flow.ts');
    expect(flow).toContain('uploadError.show(err.sent, { retry: () => void pickRef.current(file, capture) })');
    expect(read('steps/address/AddressEntranceStep.tsx')).toContain('{flow.uploadErrorSheet}');
  });

  it('the ID document sides, on the review and the hand-over', () => {
    const code = read('steps/DocumentCaptureStep.tsx');
    expect(code).toContain('uploadErrorSheet.show(err, { retry: () => void continueRef.current() })');
    expect(code.match(/\{uploadErrorSheet\.sheet\}/g)).toHaveLength(2);
  });
});
