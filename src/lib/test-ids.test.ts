import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVerificationApi } from '../services/api';
import {
  TEST_ID_OUTCOME_KEYS, pickTestId, sandboxTestIdsFrom, testIdLabel, testIdsControlShown, testIdsOffered, testIdSelected, type SandboxTestId,
} from './test-ids';
import { DEFAULT_TEXTS } from '../i18n/catalogue';

const ROWS: SandboxTestId[] = [
  { number: '00000000001', outcome: 'verified', label: 'Verified', tone: 'success' },
  { number: '00000000002', outcome: 'not_found', label: 'Not found', tone: 'warning' },
  { number: '00000000004', outcome: 'selfie_mismatch', label: 'Selfie mismatch', tone: 'danger' },
];

afterEach(() => vi.unstubAllGlobals());

describe('where the Test data control shows', () => {
  it('is offered only where the server simulates test IDs', () => {
    expect(testIdsOffered('SANDBOX')).toBe(true);
    expect(testIdsOffered('DEVELOPMENT')).toBe(true);
    for (const environment of ['PRODUCTION', undefined, null]) expect(testIdsOffered(environment)).toBe(false);
  });

  it('shows for a number-only ID with test IDs in Sandbox and Development', () => {
    for (const environment of ['SANDBOX', 'DEVELOPMENT']) {
      expect(testIdsControlShown({ environment, numberOnly: true, testIds: ROWS })).toBe(true);
    }
  });

  it('is never shown in Production, even with rows', () => {
    expect(testIdsControlShown({ environment: 'PRODUCTION', numberOnly: true, testIds: ROWS })).toBe(false);
    expect(testIdsControlShown({ environment: undefined, numberOnly: true, testIds: ROWS })).toBe(false);
  });

  it('is not shown for a document ID, with no rows, or in the builder preview', () => {
    expect(testIdsControlShown({ environment: 'SANDBOX', numberOnly: false, testIds: ROWS })).toBe(false);
    expect(testIdsControlShown({ environment: 'SANDBOX', numberOnly: true, testIds: [] })).toBe(false);
    expect(testIdsControlShown({ environment: 'SANDBOX', previewMode: true, numberOnly: true, testIds: ROWS })).toBe(false);
  });
});

describe('a test ID row', () => {
  it('is labelled through the SDK text for its outcome, else the server label', () => {
    const t = (key: string) => DEFAULT_TEXTS[key] ?? key;
    expect(testIdLabel(ROWS[1]!, t)).toBe('Not found');
    expect(testIdLabel({ ...ROWS[0]!, outcome: 'document_expired', label: 'Document expired' }, t)).toBe('Document expired');
  });

  it('has an English text in sentence case for every outcome', () => {
    for (const key of Object.values(TEST_ID_OUTCOME_KEYS)) {
      const text = DEFAULT_TEXTS[key];
      expect(text, key).toBeTruthy();
      expect(text!.replace(/\bID\b/gu, 'id').slice(1)).toBe(text!.replace(/\bID\b/gu, 'id').slice(1).toLowerCase());
    }
  });

  it('keeps only well-formed rows from the server', () => {
    expect(sandboxTestIdsFrom({ testIds: [...ROWS, { number: 1 }, { ...ROWS[0], tone: 'pink' }] })).toEqual(ROWS);
    expect(sandboxTestIdsFrom(null)).toEqual([]);
  });

  it('when picked fills the field, closes the sheet and returns focus, in that order', () => {
    const calls: string[] = [];
    pickTestId(ROWS[2]!, {
      fill: (value) => calls.push(`fill ${value}`),
      close: () => calls.push('close'),
      refocus: () => calls.push('refocus'),
    });
    expect(calls).toEqual(['fill 00000000004', 'close', 'refocus']);
  });
});

describe('the server list', () => {
  it('asks for the ID type and country and keeps the rows', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ testIds: ROWS }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await createVerificationApi('https://api.test', 'pk_test_x').sandboxTestIds('NG', 'nin')).toEqual(ROWS);
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toBe('https://api.test/api/v1/sandbox/test-ids?country=NG&idType=nin');
  });
});

describe('testIdSelected', () => {
  const row = { number: '00000000002', outcome: 'not_found', label: 'Not found', tone: 'warning' as const };
  it('matches the field whatever its spacing or case', () => {
    expect(testIdSelected(row, '00000000002')).toBe(true);
    expect(testIdSelected(row, '000 000 000 02')).toBe(true);
    expect(testIdSelected({ ...row, number: 'A00000007' }, 'a0000-0007')).toBe(true);
  });
  it('is not selected for another number or an empty field', () => {
    expect(testIdSelected(row, '00000000001')).toBe(false);
    expect(testIdSelected(row, '')).toBe(false);
    expect(testIdSelected(row, null)).toBe(false);
  });
});
