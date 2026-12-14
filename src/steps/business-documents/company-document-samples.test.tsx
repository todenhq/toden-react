import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SampleDocument } from '../../lib/sample-documents';

// ─── Company documents: "Use a sample document" ──────────────────────────────
//
// The company document step offered no sample (user, 2026-12-12: "business
// document does not have sample data?"). The open group's card now offers the
// server's sample company pages that are one of the group's documents, pinned
// above "Protected by" with StepFooter as the other document steps are. RN's
// companyDocumentSamples.test.ts and Flutter's company_document_samples_test
// pin the same.

const listed: { samples: SampleDocument[] } = { samples: [] };
const upload = vi.fn();
const dispatch = vi.fn();
const businessDocumentPeople = vi.fn();
vi.mock('../../hooks/useSampleDocuments', () => ({ useSampleDocuments: () => listed.samples }));
vi.mock('../../i18n', () => ({ useText: () => (key: string) => key }));
vi.mock('../../components/UploadedDocumentPage', () => ({ UploadedDocumentPage: () => null }));
vi.mock('../../context/VerificationContext', () => ({
  useVerificationContext: () => ({
    state: { sessionId: 'sess_1', businessApplication: { documents: [] }, business: { country: 'NG', registrationNumber: 'RC0000001', registrationName: '' } },
    dispatch,
  }),
}));
vi.mock('../../context/VerificationConfigContext', () => ({
  useVerificationConfig: () => ({
    api: { upload, businessDocumentPeople },
    business: { keyPeople: { enabled: true, collect: true } },
  }),
}));

import { GroupPanel } from './GroupPanel';
import { useGroupUpload } from './use-group-upload';
import { samplesForInput, groupDocumentOf } from '../../lib/sample-documents';
import type { BusinessDocumentGroup } from '../../lib/business-document-groups';

const page = (id: string, documents: string[]): SampleDocument => ({
  id, kind: 'business_document', label: id, mediaTypes: ['business_document'], documents, imageUrl: `https://api.test/${id}.jpg`, width: 900, height: 1273,
});
const MEMBERS = page('sample_register_of_members', ['shareholder_register']);
const DIRECTORS = page('sample_register_of_directors', ['register_of_directors']);
const CERTIFICATE = page('sample_certificate_of_incorporation', ['incorporation_certificate', 'business_registration']);
const BILL: SampleDocument = { ...page('sample_utility_bill', ['utility_bill']), kind: 'proof_of_address', mediaTypes: ['proof_of_address', 'supporting_document'] };

const OWNERSHIP: BusinessDocumentGroup = {
  key: 'ownership', title: 'Ownership', required: true,
  types: [{ key: 'ubo_declaration', label: 'UBO', maxAgeMonths: null }, { key: 'shareholder_register', label: 'Members', maxAgeMonths: null }],
};
const FINANCIAL: BusinessDocumentGroup = {
  key: 'financial', title: 'Financial', required: false, types: [{ key: 'financial_statements', label: 'Accounts', maxAgeMonths: null }],
};

/** Renders a group's card once, handing back the hook it was drawn with. */
function renderPanel(group: BusinessDocumentGroup) {
  let docs: ReturnType<typeof useGroupUpload> | null = null;
  function Probe() {
    docs = useGroupUpload();
    return <GroupPanel group={group} number={1} total={2} docs={docs} />;
  }
  const html = renderToStaticMarkup(<Probe />);
  return { html, docs: docs! };
}

beforeEach(() => {
  upload.mockReset();
  dispatch.mockReset();
  businessDocumentPeople.mockReset();
  businessDocumentPeople.mockResolvedValue({ read: true, people: [] });
});

describe('the samples for a company document group', () => {
  it('are the company pages that are any of the group\'s documents, and nothing else', () => {
    const all = [MEMBERS, DIRECTORS, CERTIFICATE, BILL];
    const keys = (group: BusinessDocumentGroup) => samplesForInput(all, { type: 'business_document', documents: group.types.map((t) => t.key) }).map((s) => s.id);
    expect(keys(OWNERSHIP)).toEqual(['sample_register_of_members']);
    expect(keys(FINANCIAL)).toEqual([]);
    // A proof of address sample is never a company document, even for the address group.
    expect(samplesForInput(all, { type: 'business_document', documents: ['utility_bill'] })).toEqual([]);
  });

  it('files a picked page as the group\'s document it is', () => {
    expect(groupDocumentOf(CERTIFICATE, ['registry_extract', 'business_registration', 'incorporation_certificate'])).toBe('business_registration');
    expect(groupDocumentOf(CERTIFICATE, ['memart'])).toBeNull();
  });
});

describe('the open group\'s card', () => {
  it('offers a sample, pinned with StepFooter, for a group a sample fits', () => {
    listed.samples = [MEMBERS, DIRECTORS];
    expect(renderPanel(OWNERSHIP).html).toContain('uploadDocument.sample.use');
  });

  it('offers none in Production (the list is empty there) or when no sample fits', () => {
    listed.samples = [];
    expect(renderPanel(OWNERSHIP).html).not.toContain('uploadDocument.sample.use');
    listed.samples = [MEMBERS, DIRECTORS];
    expect(renderPanel(FINANCIAL).html).not.toContain('uploadDocument.sample.use');
  });

  it('is pinned above "Protected by" like the other document steps, and only while the card holds no file', () => {
    const source = readFileSync(join(new URL('.', import.meta.url).pathname, 'GroupPanel.tsx'), 'utf8');
    const action = source.slice(source.indexOf('{!uploaded && !pending && ('));
    expect(action.indexOf('<StepFooter>')).toBeLessThan(action.indexOf('<SampleDocumentAction'));
    expect(action).toContain("input={{ type: 'business_document', documents: group.types.map((type) => type.key) }}");
  });

  it('attaches a picked sample as the group\'s upload, sent by its id, and reads its people', async () => {
    listed.samples = [MEMBERS];
    upload.mockResolvedValue('med_sample');
    const { docs } = renderPanel(OWNERSHIP);
    const image = `data:image/jpeg;base64,${btoa('jpeg')}`;
    expect(await docs.takeSample(OWNERSHIP, { sample: MEMBERS, image })).toBe(true);
    expect(upload).toHaveBeenCalledWith(expect.any(File), 'business_document', { sampleId: 'sample_register_of_members' });
    expect(dispatch).toHaveBeenCalledWith({
      type: 'SET_BUSINESS_APPLICATION',
      payload: { documents: [expect.objectContaining({ type: 'shareholder_register', group: 'ownership', mediaId: 'med_sample' })] },
    });
    expect(dispatch).toHaveBeenCalledWith({ type: 'DOCUMENT_PEOPLE_READING', payload: { mediaId: 'med_sample' } });
    expect(businessDocumentPeople).toHaveBeenCalledWith(expect.objectContaining({ mediaId: 'med_sample', group: 'ownership' }));
  });
});
