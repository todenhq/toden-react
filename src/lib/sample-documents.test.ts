import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  backSampleFor, isPassportIdType, rememberSampleImage, resetSampleImages, sampleDocumentsOffered, sampleIdOf, sampleImageFile, samplesForInput,
  supportingSampleDocument, type SampleDocument,
} from './sample-documents';
import { captureUploadOptions, rememberCaptureSource, resetCaptureSources } from './document-capture-source';
import { setUploadSessionId } from './upload-session';
import { createVerificationApi } from '../services/api';

/** The server's list, as GET /sample-documents answers it. */
const SAMPLES: SampleDocument[] = [
  { id: 'sample_id_card_front', kind: 'id_front', label: 'Sample ID card, front', mediaTypes: ['document_front'], documents: [], imageUrl: 'https://api.test/a.jpg', width: 1012, height: 638 },
  { id: 'sample_id_card_back', kind: 'id_back', label: 'Sample ID card, back', mediaTypes: ['document_back'], documents: [], imageUrl: 'https://api.test/b.jpg', width: 1012, height: 638 },
  { id: 'sample_passport', kind: 'passport', label: 'Sample passport', mediaTypes: ['document_front'], documents: [], imageUrl: 'https://api.test/p.jpg', width: 1250, height: 880 },
  { id: 'sample_utility_bill', kind: 'proof_of_address', label: 'Sample utility bill', mediaTypes: ['proof_of_address', 'supporting_document'], documents: ['utility_bill', 'electricity_bill', 'water_bill'], imageUrl: 'https://api.test/u.jpg', width: 900, height: 1273 },
  { id: 'sample_bank_statement', kind: 'proof_of_address', label: 'Sample bank statement', mediaTypes: ['proof_of_address', 'supporting_document'], documents: ['bank_statement', 'proof_of_funds'], imageUrl: 'https://api.test/s.jpg', width: 900, height: 1273 },
  { id: 'sample_employment_letter', kind: 'supporting_document', label: 'Sample employment letter', mediaTypes: ['supporting_document'], documents: ['employment_letter', 'employer_letter'], imageUrl: 'https://api.test/l.jpg', width: 900, height: 1273 },
  { id: 'sample_signature', kind: 'supporting_document', label: 'Sample signature', mediaTypes: ['supporting_document'], documents: ['signature', 'signature_specimen'], imageUrl: 'https://api.test/g.jpg', width: 900, height: 420 },
];

afterEach(() => {
  resetSampleImages();
  resetCaptureSources();
  setUploadSessionId(null);
  vi.unstubAllGlobals();
});

describe('sample documents are offered', () => {
  it('in Sandbox only, as the server reports it', () => {
    expect(sampleDocumentsOffered('SANDBOX')).toBe(true);
    expect(sampleDocumentsOffered('DEVELOPMENT')).toBe(true);
    for (const environment of ['PRODUCTION', undefined, null]) expect(sampleDocumentsOffered(environment)).toBe(false);
  });
});

describe('the samples for an input', () => {
  const ids = (input: Parameters<typeof samplesForInput>[1]) => samplesForInput(SAMPLES, input).map((s) => s.id);

  it('gives an ID card front its front, a passport its page, and a back its back: one each, picked at once', () => {
    expect(ids({ type: 'document_front' })).toEqual(['sample_id_card_front']);
    expect(ids({ type: 'document_front', passport: true })).toEqual(['sample_passport']);
    expect(ids({ type: 'document_back' })).toEqual(['sample_id_card_back']);
  });

  // 2026-12-11: an "Identity slip" offered, and took, the employment letter.
  it('gives a proof of address only the sample of the chosen kind, and follows the kind', () => {
    expect(ids({ type: 'proof_of_address', document: 'utility_bill' })).toEqual(['sample_utility_bill']);
    expect(ids({ type: 'proof_of_address', document: 'bank_statement' })).toEqual(['sample_bank_statement']);
    expect(ids({ type: 'proof_of_address', document: 'tenancy_agreement' })).toEqual([]);
  });

  // 2026-12-12: "Identity slip" showed no "Use a sample document" after the
  // signature card was skipped: no sample was an identity slip. Core now
  // lists one; an older server's list still offers none.
  it('gives an identity slip the server\'s identity slip sample', () => {
    const withSlip: SampleDocument[] = [...SAMPLES, { id: 'sample_identity_slip', kind: 'supporting_document', label: 'Sample identity slip', mediaTypes: ['supporting_document'], documents: ['identity_slip'], imageUrl: 'https://api.test/i.jpg', width: 1100, height: 620 }];
    expect(samplesForInput(withSlip, { type: 'supporting_document', document: 'identity_slip' }).map((s) => s.id)).toEqual(['sample_identity_slip']);
    expect(samplesForInput(withSlip, { type: 'supporting_document', document: 'employment_letter' }).map((s) => s.id)).toEqual(['sample_employment_letter']);
  });

  it('gives a supporting document only the sample that is that document', () => {
    expect(ids({ type: 'supporting_document', document: 'identity_slip' })).toEqual([]);
    expect(ids({ type: 'supporting_document', document: 'employment_letter' })).toEqual(['sample_employment_letter']);
    expect(ids({ type: 'supporting_document', document: 'proof_of_funds' })).toEqual(['sample_bank_statement']);
    expect(ids({ type: 'supporting_document', document: 'signature_specimen' })).toEqual(['sample_signature']);
  });

  it('gives the signature to a slot that can be signed, whatever it is keyed', () => {
    expect(supportingSampleDocument('wet_signature', 'draw_or_upload')).toBe('signature');
    expect(supportingSampleDocument('identity_slip', 'upload')).toBe('identity_slip');
    expect(supportingSampleDocument('identity_slip', undefined)).toBe('identity_slip');
    expect(ids({ type: 'supporting_document', document: supportingSampleDocument('wet_signature', 'draw_or_upload') })).toEqual(['sample_signature']);
  });

  it('gives a document input that names no document nothing, and a sample never for another upload type', () => {
    expect(ids({ type: 'supporting_document' })).toEqual([]);
    expect(ids({ type: 'proof_of_address' })).toEqual([]);
    // The signature is a supporting document upload only.
    expect(ids({ type: 'proof_of_address', document: 'signature' })).toEqual([]);
  });

  it('gives an older server with no documents field none for a named input, and still the ID sides', () => {
    const older = SAMPLES.map(({ documents: _documents, ...sample }) => sample);
    expect(samplesForInput(older, { type: 'proof_of_address', document: 'utility_bill' })).toEqual([]);
    expect(samplesForInput(older, { type: 'supporting_document', document: 'employment_letter' })).toEqual([]);
    expect(samplesForInput(older, { type: 'document_front' }).map((s) => s.id)).toEqual(['sample_id_card_front']);
  });

  it('offers nothing for an input no sample fits', () => {
    expect(ids({ type: 'selfie' })).toEqual([]);
    expect(samplesForInput([], { type: 'document_front' })).toEqual([]);
  });

  it('pairs an ID card front with its back, and a passport with nothing', () => {
    expect(backSampleFor(SAMPLES, SAMPLES[0]!)?.id).toBe('sample_id_card_back');
    expect(backSampleFor(SAMPLES, SAMPLES[2]!)).toBeNull();
  });

  it('knows a passport by its ID type', () => {
    expect(isPassportIdType('international_passport')).toBe(true);
    expect(isPassportIdType('PASSPORT')).toBe(true);
    expect(isPassportIdType('drivers_license')).toBe(false);
    expect(isPassportIdType(null)).toBe(false);
  });
});

// 2026-12-11: three sample ID cards, one per invented holder, each front naming its own back.
describe('three sample ID cards', () => {
  const card = (n: string, side: 'front' | 'back', backId?: string): SampleDocument => ({
    id: `sample_id_card_${side}${n}`, kind: side === 'front' ? 'id_front' : 'id_back', label: `Sample ID card ${side}${n}`,
    mediaTypes: [side === 'front' ? 'document_front' : 'document_back'], documents: [], ...(backId ? { backId } : {}),
    imageUrl: `https://api.test/${side}${n}.jpg`, width: 1012, height: 638,
  });
  const THREE = [
    card('', 'front', 'sample_id_card_back'), card('', 'back'),
    card('_2', 'front', 'sample_id_card_back_2'), card('_2', 'back'),
    card('_3', 'front', 'sample_id_card_back_3'), card('_3', 'back'),
  ];

  it('offers all three fronts to choose from, and all three backs for a back', () => {
    expect(samplesForInput(THREE, { type: 'document_front' }).map((s) => s.id)).toEqual(['sample_id_card_front', 'sample_id_card_front_2', 'sample_id_card_front_3']);
    expect(samplesForInput(THREE, { type: 'document_back' })).toHaveLength(3);
  });

  it("brings the picked front's own back", () => {
    expect(backSampleFor(THREE, THREE[2]!)?.id).toBe('sample_id_card_back_2');
    expect(backSampleFor(THREE, THREE[4]!)?.id).toBe('sample_id_card_back_3');
  });

  it('falls back to the first back when the server names none (an older server)', () => {
    const older = THREE.map(({ backId: _backId, ...sample }) => sample);
    expect(backSampleFor(older, older[4]!)?.id).toBe('sample_id_card_back');
  });
});

describe('a picked sample at upload', () => {
  const image = 'data:image/jpeg;base64,/9j/AA==';

  it('is named by its id instead of being sent, whatever its capture source says', () => {
    rememberCaptureSource(image, 'upload');
    rememberSampleImage(image, 'sample_passport');
    expect(sampleIdOf(image)).toBe('sample_passport');
    expect(captureUploadOptions(image)).toEqual({ sampleId: 'sample_passport' });
  });

  it('leaves a real photo as it was', () => {
    rememberCaptureSource('data:image/jpeg;base64,real', 'camera');
    expect(captureUploadOptions('data:image/jpeg;base64,real')).toEqual({ capture: 'camera', fileMetadata: null });
  });

  it('becomes a JPEG file named after the sample, for the inputs that preview a file', () => {
    const file = sampleImageFile(image, 'sample_utility_bill');
    expect(file.name).toBe('sample_utility_bill.jpg');
    expect(file.type).toBe('image/jpeg');
    expect(file.size).toBe(4);
  });

  it('posts the id, type and session to /upload/sample and never sends the bytes', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ mediaId: 'med_sample', sampleId: 'sample_passport' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    setUploadSessionId('sess_1');
    const api = createVerificationApi('https://api.test', 'pk_test_x');
    const id = await api.upload(new Blob(['ignored']), 'document_front', { sampleId: 'sample_passport' });
    expect(id).toBe('med_sample');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.test/api/v1/upload/sample');
    expect(JSON.parse(init.body as string)).toEqual({ sampleId: 'sample_passport', type: 'document_front', sessionId: 'sess_1' });
  });

  it('lists the samples from the server', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ samples: SAMPLES }), { status: 200 })));
    expect(await createVerificationApi('https://api.test', 'pk_test_x').sampleDocuments()).toHaveLength(SAMPLES.length);
  });
});

describe('a sample image address', () => {
  it('is taken on the API this SDK reaches, whatever the server calls itself', async () => {
    const { sampleImageOnApi } = await import('./sample-documents');
    expect(sampleImageOnApi('http://172.20.10.2:3001/api/kyc/assets/sample-documents/utility-bill.jpg', 'https://172.20.10.3:3444/api/v1'))
      .toBe('https://172.20.10.3:3444/api/v1/assets/sample-documents/utility-bill.jpg');
    expect(sampleImageOnApi('https://cdn.example/other.jpg', 'https://api.test/api/v1')).toBe('https://cdn.example/other.jpg');
  });
});
