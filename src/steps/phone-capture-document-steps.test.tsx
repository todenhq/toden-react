import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initialVerificationState } from '../context/VerificationContext';
import type { VerificationState } from '../context/types';

// "Use your phone instead" on the document steps (lib/phone-capture.ts): proof
// of address, supporting documents and company documents offer it under their
// own action on a computer, with the step's own line, while a document is
// still to come; never on a phone or tablet.

const ctx: { desktop: boolean; state: VerificationState } = {
  desktop: true,
  state: { ...initialVerificationState, sessionId: 'ses_root' },
};

const config = {
  apiKey: 'pk_test_x',
  country: 'NG',
  serverConfig: { status: 'ready', idTypes: [], environment: 'PRODUCTION' },
  proofOfAddress: { enabled: true, documentTypes: ['utility_bill'] },
  supportingDocuments: { enabled: true, types: [{ key: 'payslip', label: 'Payslip', required: true }] },
  business: { country: 'NG', documents: { enabled: true } },
  api: {},
};

vi.mock('../i18n', async (original) => ({
  ...(await original<typeof import('../i18n')>()),
  useText: () => (key: string) => key,
}));
vi.mock('../lib/use-desktop-device', () => ({ useDesktopDevice: () => ctx.desktop }));
vi.mock('../context/VerificationConfigContext', () => ({
  useVerificationConfig: () => config,
  useOptionalVerificationConfig: () => config,
}));
vi.mock('../context/VerificationContext', async (original) => ({
  ...(await original<typeof import('../context/VerificationContext')>()),
  useVerificationContext: () => ({ state: ctx.state, dispatch: () => undefined }),
}));

import { ProofOfAddressStep } from './ProofOfAddressStep';
import { SupportingDocumentsStep } from './SupportingDocumentsStep';
import { BusinessDocumentsStep } from './BusinessDocumentsStep';

const STEPS = [
  ['proof-of-address', ProofOfAddressStep, 'handoff.capture.description.proofOfAddress'],
  ['supporting-documents', SupportingDocumentsStep, 'handoff.capture.description.supportingDocuments'],
  ['business-documents', BusinessDocumentsStep, 'handoff.capture.description.businessDocuments'],
] as const;

beforeEach(() => {
  ctx.desktop = true;
  ctx.state = { ...initialVerificationState, sessionId: 'ses_root' };
});

describe('the document steps on a computer', () => {
  it.each(STEPS)('%s offers the phone under its action, with its own line', (step, Step, line) => {
    const html = renderToStaticMarkup(<Step />);
    expect(html).toContain('handoff.capture.offer');
    expect(html).toContain(`id="phone-capture-${step}-description"`);
    expect(html).toContain(line);
  });
});

describe('the document steps on a phone or tablet', () => {
  it.each(STEPS)('%s never offers it', (_step, Step) => {
    ctx.desktop = false;
    expect(renderToStaticMarkup(<Step />)).not.toContain('handoff.capture.offer');
  });
});

describe('a document step with nothing left to take', () => {
  it('drops the offer once the proof of address is uploaded', () => {
    ctx.state = { ...ctx.state, mediaIds: { proofOfAddress: 'med_poa' }, poaDocumentType: 'utility_bill', poaCountry: 'NG' };
    expect(renderToStaticMarkup(<ProofOfAddressStep />)).not.toContain('handoff.capture.offer');
  });

  it('drops it once every supporting document is in', () => {
    ctx.state = { ...ctx.state, supportingDocuments: [{ type: 'payslip', mediaId: 'med_s' }] };
    expect(renderToStaticMarkup(<SupportingDocumentsStep />)).not.toContain('handoff.capture.offer');
  });
});

describe('documents a phone gave back', () => {
  // Restored uploads carry no bytes: each shows as the step's own ticked page.
  it('show on the proof of address step\'s own page, with the kind the phone chose', () => {
    ctx.state = { ...ctx.state, mediaIds: { proofOfAddress: 'med_poa' }, poaDocumentType: 'utility_bill', poaCountry: 'NG' };
    const html = renderToStaticMarkup(<ProofOfAddressStep />);
    expect(html).toContain('data-uploaded-page');
    expect(html).toContain('proofOfAddress.uploaded');
  });

  it('show on the supporting documents step\'s own page', () => {
    ctx.state = { ...ctx.state, supportingDocuments: [{ type: 'payslip', mediaId: 'med_s', method: 'uploaded' }] };
    expect(renderToStaticMarkup(<SupportingDocumentsStep />)).toContain('data-uploaded-page');
  });

  it('show on the company documents step\'s own page', () => {
    ctx.state = {
      ...ctx.state,
      businessApplication: {
        ...ctx.state.businessApplication,
        documents: [{ type: 'incorporation_certificate', mediaId: 'med_c', fileName: 'certificate.jpg' }],
      },
    };
    const html = renderToStaticMarkup(<BusinessDocumentsStep />);
    expect(html).toContain('data-uploaded-page');
    expect(html).not.toContain('handoff.capture.offer');
  });
});
