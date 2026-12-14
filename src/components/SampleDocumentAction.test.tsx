import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SampleDocument } from '../lib/sample-documents';

const listed: { samples: SampleDocument[] } = { samples: [] };
vi.mock('../hooks/useSampleDocuments', () => ({ useSampleDocuments: () => listed.samples }));
vi.mock('../i18n', () => ({ useText: () => (key: string) => key }));

import { SampleDocumentAction } from './SampleDocumentAction';

const PASSPORT: SampleDocument = {
  id: 'sample_passport', kind: 'passport', label: 'Sample passport', mediaTypes: ['document_front'], imageUrl: 'https://api.test/p.jpg', width: 1250, height: 880,
};

const LETTER: SampleDocument = {
  id: 'sample_employment_letter', kind: 'supporting_document', label: 'Sample employment letter', mediaTypes: ['supporting_document'],
  documents: ['employment_letter'], imageUrl: 'https://api.test/l.jpg', width: 900, height: 1273,
};

const render = () => renderToStaticMarkup(<SampleDocumentAction input={{ type: 'document_front', passport: true }} onPick={() => undefined} />);

describe('Use a sample document', () => {
  it('is not there outside Sandbox, where the list is empty', () => {
    listed.samples = [];
    expect(render()).toBe('');
  });

  it('is a secondary action with its icon and words in Sandbox', () => {
    listed.samples = [PASSPORT];
    const html = render();
    expect(html).toContain('uploadDocument.sample.use');
    expect(html).toContain('type="button"');
    // Not the screen's main action: never the filled primary button.
    expect(html).not.toContain('bg-primary text-primary-foreground');
  });

  it('is not there when no sample fits the input', () => {
    listed.samples = [PASSPORT];
    expect(renderToStaticMarkup(<SampleDocumentAction input={{ type: 'document_back' }} onPick={() => undefined} />)).toBe('');
  });

  // 2026-12-11: an "Identity slip" offered the employment letter.
  it('is not there for a document no sample is, and is there for one a sample is', () => {
    listed.samples = [LETTER];
    const forDocument = (document: string) =>
      renderToStaticMarkup(<SampleDocumentAction input={{ type: 'supporting_document', document }} onPick={() => undefined} />);
    expect(forDocument('identity_slip')).toBe('');
    expect(forDocument('employment_letter')).toContain('uploadDocument.sample.use');
  });
});
