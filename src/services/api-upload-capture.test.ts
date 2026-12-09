import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVerificationApi } from './api';

// Each document upload says how it was captured (`capture`: camera or upload),
// so the result can show whether it was scanned or picked from a file.

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Uploads through a stubbed fetch and returns the form that was sent. */
async function sentForm(run: (api: ReturnType<typeof createVerificationApi>) => Promise<unknown>): Promise<FormData> {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ mediaId: 'media_1' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  await run(createVerificationApi('https://core.example.test', 'pk_test_example'));
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(url).toBe('https://core.example.test/api/v1/upload');
  return init.body as FormData;
}

const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });

describe('upload', () => {
  it('sends capture=camera for a photo the SDK camera took', async () => {
    const form = await sentForm((api) => api.upload(jpeg(), 'document_front', { capture: 'camera' }));
    expect(form.get('type')).toBe('document_front');
    expect(form.get('capture')).toBe('camera');
  });

  it('sends capture=upload for a file the person picked', async () => {
    const form = await sentForm((api) => api.upload(jpeg(), 'proof_of_address', { capture: 'upload' }));
    expect(form.get('type')).toBe('proof_of_address');
    expect(form.get('capture')).toBe('upload');
  });

  it('sends no capture when none is given (a selfie, a recording)', async () => {
    const form = await sentForm((api) => api.upload(jpeg(), 'selfie'));
    expect(form.get('type')).toBe('selfie');
    expect(form.has('capture')).toBe(false);
  });
});
