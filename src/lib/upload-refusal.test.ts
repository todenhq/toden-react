import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVerificationApi, VerificationApiError } from '../services/api';
import { createTextFn, defaultText } from '../i18n/translate';
import { DEFAULT_TEXTS } from '../i18n/catalogue';
import { CUSTOMISABLE_KEYS } from '../i18n/customisable';
import { isPdfPasswordProtected, uploadRefusalText } from './upload-refusal';

// A PDF that needs a password to open cannot be read, so the server refuses
// the upload with 400 { error: <English sentence>, code: 'pdf_password_protected' }.
// The person is told so where they picked the file, in the flow's language,
// instead of a generic "upload failed" that sends them to retry the same file.

const SERVER_SENTENCE =
  'This PDF is locked with a password. Upload a copy without the password, or a photo or screenshot of the page.';
const KEY = 'general.error.pdfPasswordProtected';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Uploads a PDF through a fetch stubbed to answer [status] with [body]; returns what it threw. */
async function uploadRefusedWith(status: number, body: Record<string, unknown>): Promise<unknown> {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
    ),
  );
  const api = createVerificationApi('https://core.example.test', 'pk_test_example');
  const pdf = new Blob([new Uint8Array([0x25, 0x50, 0x44, 0x46])], { type: 'application/pdf' });
  return api.upload(pdf, 'proof_of_address', { capture: 'upload' }).then(
    () => {
      throw new Error('the upload should have been refused');
    },
    (err: unknown) => err,
  );
}

describe('a password-locked PDF', () => {
  it('is a fixed text, so a workflow cannot reword it', () => {
    expect(DEFAULT_TEXTS[KEY]).toBe(SERVER_SENTENCE);
    expect(CUSTOMISABLE_KEYS.has(KEY)).toBe(false);
  });

  it('is recognised from the upload refusal and shown instead of the step error', async () => {
    const err = await uploadRefusedWith(400, { error: SERVER_SENTENCE, code: 'pdf_password_protected' });
    expect(err).toBeInstanceOf(VerificationApiError);
    expect(isPdfPasswordProtected(err)).toBe(true);
    for (const fallback of [
      'proofOfAddress.error.uploadFailed',
      'supportingDocuments.error.uploadFailed',
      'business.documents.errorUpload',
    ]) {
      expect(uploadRefusalText(err, fallback, defaultText)).toBe(SERVER_SENTENCE);
    }
  });

  it("is shown in the flow's language, not the server's English", async () => {
    const err = await uploadRefusedWith(400, { error: SERVER_SENTENCE, code: 'pdf_password_protected' });
    const french = 'Ce PDF est verrouillé par un mot de passe.';
    const t = createTextFn(undefined, 'fr', {}, { [SERVER_SENTENCE]: french });
    expect(uploadRefusalText(err, 'proofOfAddress.error.uploadFailed', t)).toBe(french);
  });
});

describe('any other upload refusal', () => {
  it('keeps the step error when the 400 carries no code', async () => {
    const err = await uploadRefusedWith(400, { error: 'Unsupported file type' });
    expect(isPdfPasswordProtected(err)).toBe(false);
    expect(uploadRefusalText(err, 'proofOfAddress.error.uploadFailed', defaultText)).toBe(
      defaultText('proofOfAddress.error.uploadFailed'),
    );
  });

  it('keeps the step error for another code, a network failure or a non-API error', () => {
    const other = new VerificationApiError('nope', 400, 'nope', { error: 'nope', code: 'something_else' });
    for (const err of [other, new TypeError('Failed to fetch'), new Error('boom'), undefined]) {
      expect(uploadRefusalText(err, 'business.documents.errorUpload', defaultText)).toBe(
        defaultText('business.documents.errorUpload'),
      );
    }
  });
});
