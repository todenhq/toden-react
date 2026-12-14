import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ─── A restored upload's picture (user, 2026-12-12) ─────────────────────────
//
// After a resume or a phone's hand-back a step holds upload ids and no bytes,
// and drew a ticked blank page. The picture is fetched back from the session
// (GET /session/:sessionId/media/:mediaId) and shown as a fresh upload is: a
// skeleton while it comes, the ticked page when it cannot be had, and a fresh
// upload never asks. Signatures and the ID's sides too. Synthetic ids only.

type Preview = (sessionId: string, mediaId: string) => Promise<Blob>;

const flow = vi.hoisted(() => ({
  api: null as null | { sessionMediaPreview: import('vitest').Mock<(sessionId: string, mediaId: string) => Promise<Blob>> },
  sessionId: null as string | null,
}));

vi.mock('../i18n', () => ({ useText: () => (key: string) => key }));
vi.mock('../context/VerificationConfigContext', async (original) => ({
  ...(await original<typeof import('../context/VerificationConfigContext')>()),
  useOptionalVerificationConfig: () => (flow.api ? { api: flow.api } : null),
}));
vi.mock('../context/VerificationContext', async (original) => ({
  ...(await original<typeof import('../context/VerificationContext')>()),
  useOptionalVerificationContext: () => (flow.sessionId ? { state: { sessionId: flow.sessionId } } : null),
}));

import { createVerificationApi, VerificationApiError } from '../services/api';
import { loadRestoredMedia, resetRestoredMedia } from './restored-media';
import { UploadedDocumentPage, uploadedPageView } from '../components/UploadedDocumentPage';
import { RestoredSignaturePreview } from '../components/SignaturePreview';
import { SupportingDocumentCard } from '../steps/SupportingDocumentCard';
import { restorableSide, sideStillRestoring } from '../hooks/useRestoredDocumentSides';
import { initialVerificationState, verificationReducer } from '../context/VerificationContext';

const photo = () => new File([new Uint8Array([1, 2, 3])], 'med_restored_front', { type: 'image/jpeg' });

beforeEach(() => {
  resetRestoredMedia();
  flow.api = { sessionMediaPreview: vi.fn<Preview>(async () => new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' })) };
  flow.sessionId = 'sess_restored';
});
afterEach(() => vi.unstubAllGlobals());

describe('sessionMediaPreview', () => {
  it('asks the session media route with the bearer and the device reference, and hands back the bytes', async () => {
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([9, 9]), { status: 200, headers: { 'Content-Type': 'image/png' } }));
    vi.stubGlobal('fetch', fetchMock);
    // The device reference the session start sent (lib/fingerprint.ts persistentDeviceId).
    vi.stubGlobal('localStorage', { getItem: () => 'device-synthetic-web', setItem: () => undefined });
    const blob = await createVerificationApi('https://core.example.test', 'pk_test_example').sessionMediaPreview('sess_restored', 'med_restored_front');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://core.example.test/api/v1/session/sess_restored/media/med_restored_front');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer pk_test_example');
    expect((init.headers as Record<string, string>)['X-Myaza-Device-Id']).toBe('device-synthetic-web');
    expect(blob.type).toBe('image/png');
    expect(blob.size).toBe(2);
  });

  it('rejects on a refusal', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'media_not_found' }), { status: 404 })));
    const err = await createVerificationApi('https://core.example.test', 'pk_test_example')
      .sessionMediaPreview('sess_restored', 'med_gone').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(VerificationApiError);
    expect((err as VerificationApiError).statusCode).toBe(404);
  });
});

describe('loadRestoredMedia', () => {
  it('asks once per media id for the session, sharing the answer as a typed File', async () => {
    const api = flow.api!;
    const [a, b] = await Promise.all([
      loadRestoredMedia(api, 'sess_restored', 'med_restored_front'),
      loadRestoredMedia(api, 'sess_restored', 'med_restored_front'),
    ]);
    await loadRestoredMedia(api, 'sess_restored', 'med_restored_front');
    expect(api.sessionMediaPreview).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
    expect(a?.type).toBe('image/jpeg');
    await loadRestoredMedia(api, 'sess_other', 'med_restored_front');
    expect(api.sessionMediaPreview).toHaveBeenCalledTimes(2);
  });

  it('answers null on a failure and lets a later mount ask again', async () => {
    const api = { sessionMediaPreview: vi.fn<Preview>().mockRejectedValueOnce(new VerificationApiError('gone', 404)).mockResolvedValue(new Blob(['x'], { type: 'application/pdf' })) };
    expect(await loadRestoredMedia(api, 'sess_restored', 'med_restored_poa')).toBeNull();
    const again = await loadRestoredMedia(api, 'sess_restored', 'med_restored_poa');
    expect(again?.type).toBe('application/pdf');
    expect(api.sessionMediaPreview).toHaveBeenCalledTimes(2);
  });
});

describe('the uploaded page', () => {
  it('shows a restored upload its fetched file, a skeleton while it comes, the ticked page when it fails', () => {
    expect(uploadedPageView(null, { status: 'ready', file: photo() }, 'blob:restored')).toBe('file');
    expect(uploadedPageView(null, { status: 'loading' }, null)).toBe('skeleton');
    expect(uploadedPageView(null, { status: 'ready', file: photo() }, null)).toBe('skeleton');
    expect(uploadedPageView(null, { status: 'failed' }, null)).toBe('page');
    expect(uploadedPageView(null, { status: 'idle' }, null)).toBe('page');
  });

  it('leaves a fresh upload as it was', () => {
    expect(uploadedPageView(photo(), { status: 'idle' }, 'blob:fresh')).toBe('file');
    expect(uploadedPageView(photo(), { status: 'idle' }, null)).toBe('page');
  });

  it('pulses for a restored upload in a flow, and never asks for a fresh one', () => {
    const restored = renderToStaticMarkup(<UploadedDocumentPage file={null} mediaId="med_restored_slip" label="Identity slip" />);
    expect(restored).toContain('data-uploaded-page-loading');
    expect(restored).toContain('aria-busy="true"');
    const fresh = renderToStaticMarkup(<UploadedDocumentPage file={photo()} mediaId="med_fresh_slip" label="Identity slip" />);
    expect(fresh).not.toContain('data-uploaded-page-loading');
  });

  it('draws the ticked page outside a flow, as before', () => {
    flow.sessionId = null;
    const html = renderToStaticMarkup(<UploadedDocumentPage file={null} mediaId="med_restored_slip" label="Identity slip" />);
    expect(html).toContain('data-uploaded-page');
    expect(html).not.toContain('data-uploaded-page-loading');
  });
});

describe('a signature signed on screen before this screen', () => {
  const card = (mediaId: string | null) => renderToStaticMarkup(
    <SupportingDocumentCard
      position={1} total={1} label="Signature specimen" description={null} required reads={[]}
      fileName="Signature specimen" file={null} mediaId={mediaId} uploading={false} error={null}
      onPick={() => undefined} onRemove={() => undefined} capture="draw" drawn
      onSign={() => undefined} onTakePhoto={() => undefined}
    />,
  );

  it('fetches its saved picture into the Signed row, pulsing while it comes', () => {
    const html = card('med_restored_signature');
    expect(html).toContain('data-signature-loading');
    expect(html).toContain('supportingDocuments.signature.saved');
  });

  it('keeps the pen mark when there is nothing to fetch', () => {
    flow.sessionId = null;
    const html = renderToStaticMarkup(<RestoredSignaturePreview mediaId="med_restored_signature" label="Signature" fallback={<i data-pen-mark />} />);
    expect(html).toContain('data-pen-mark');
    expect(card(null)).not.toContain('data-signature-loading');
  });
});

describe('the ID\'s restored sides', () => {
  it('fetch only a side with an id and no photo, while the step asks', () => {
    expect(restorableSide(true, 'med_restored_front', null)).toBe('med_restored_front');
    expect(restorableSide(true, 'med_restored_front', 'data:image/jpeg;base64,AA')).toBeNull();
    expect(restorableSide(true, undefined, null)).toBeNull();
    expect(restorableSide(false, 'med_restored_front', null)).toBeNull();
  });

  it('hold the camera back until each side has come or failed', () => {
    expect(sideStillRestoring('med_restored_front', { status: 'loading' })).toBe(true);
    expect(sideStillRestoring('med_restored_front', { status: 'ready', file: photo() })).toBe(true);
    expect(sideStillRestoring('med_restored_front', { status: 'failed' })).toBe(false);
    expect(sideStillRestoring(null, { status: 'idle' })).toBe(false);
    const pdf = new File(['%PDF'], 'x', { type: 'application/pdf' });
    expect(sideStillRestoring('med_restored_front', { status: 'ready', file: pdf })).toBe(false);
  });

  it('become the photos only while their side still holds that upload', () => {
    const state = { ...initialVerificationState, mediaIds: { documentFront: 'med_restored_front', documentBack: 'med_restored_back' } };
    const image = 'data:image/jpeg;base64,AA';
    const front = verificationReducer(state, { type: 'RESTORE_DOCUMENT_PREVIEW', payload: { mediaId: 'med_restored_front', image } });
    expect(front.documentFrontImage).toBe(image);
    const back = verificationReducer(front, { type: 'RESTORE_DOCUMENT_PREVIEW', payload: { mediaId: 'med_restored_back', image } });
    expect(back.documentBackImage).toBe(image);
    const stale = verificationReducer(state, { type: 'RESTORE_DOCUMENT_PREVIEW', payload: { mediaId: 'med_retaken', image } });
    expect(stale).toBe(state);
  });
});
