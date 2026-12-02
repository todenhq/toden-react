import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { verificationReducer } from '../context/VerificationContext';

// ONE ID to offer is no choice: the list is never shown (user, 2026-12-02).
// The ID is picked and the flow goes on to its number or capture; Back from
// there arrives on the list flagged and steps on back past it.

const step = readFileSync(new URL('./IdTypeStep.tsx', import.meta.url).pathname, 'utf8');
const capture = readFileSync(new URL('./DocumentCaptureStep.tsx', import.meta.url).pathname, 'utf8');

describe('an ID list of one', () => {
  it('is skipped on any flow, single-ID or multi-ID, unless the country is picked on it', () => {
    expect(step).toMatch(/visibleTypes\.length === 1 && !countryHere/);
    expect(step).not.toMatch(/plan && visibleTypes\.length === 1/);
  });

  it('steps on back past itself when arrived at by Back, and forward otherwise', () => {
    expect(step).toMatch(/if \(state\.arrivedBack\) handleBack\(\);\s*else handleSelect\(soleOption\);/);
  });

  it('is told it was arrived at by Back from the document camera', () => {
    expect(capture).toContain('dispatch({ type: "SET_STEP", payload: "id-type", back: true })');
  });
});

describe('the Back flag on a step change', () => {
  const base = { currentStep: 'id-input' } as Parameters<typeof verificationReducer>[0];

  it('is raised by a Back onto the list and dropped by any other step change', () => {
    const back = verificationReducer(base, { type: 'SET_STEP', payload: 'id-type', back: true });
    expect(back.arrivedBack).toBe(true);
    expect(verificationReducer(back, { type: 'SET_STEP', payload: 'consent' }).arrivedBack).toBe(false);
  });
});

describe('passing a list of one without a flash (2026-12-02)', () => {
  it('picks before the browser paints and draws nothing meanwhile', () => {
    expect(step).toMatch(/useLayoutEffect\(\(\) => \{[\s\S]*?if \(!soleOption\) return;/);
    expect(step).toMatch(/if \(soleOption \|\| allCommitted\) return null;/);
  });
});

describe('an ID screen with nothing to show on a multi-ID run (2026-12-02)', () => {
  const hook = readFileSync(new URL('../hooks/useReopenEmptyCheck.ts', import.meta.url).pathname, 'utf8');
  const input = readFileSync(new URL('./IdInputStep.tsx', import.meta.url).pathname, 'utf8');

  it('reopens the last ID on its own screen, before paint, from the number or the capture', () => {
    expect(hook).toMatch(/const empty = enabled && !state\.selectedIdType && last != null;/);
    expect(hook).toMatch(/type: 'UNCOMMIT_MULTI_ID_SLOT'/);
    expect(capture).toMatch(/const emptyCheck = useReopenEmptyCheck\(\);\s*return emptyCheck \? null : <DocumentCapture \/>;/);
    expect(input).toMatch(/if \(emptyCheck\) return null;/);
  });

  it('never offers every ID when the run\'s IDs are all committed', () => {
    expect(step).toMatch(/const allCommitted = plan != null && plan\.index >= plan\.count;/);
    expect(step).toMatch(/if \(soleOption \|\| allCommitted\) return null;/);
  });
});

describe('a later check keeps what it held when the applicant steps back out of it', () => {
  const slot = (idType: string, idNumber: string) => ({ idType, idNumber });
  const onSecond = {
    currentStep: 'id-input',
    selectedIdType: 'bvn',
    idNumber: '22222222222',
    multiIdSlots: [slot('nin', '11111111111')],
    multiIdHeldSlots: [],
    multiIdSlotIndex: 1,
    mediaIds: {},
    documentFrontImage: null,
    documentBackImage: null,
    documentFrontVideoBlob: null,
    documentBackVideoBlob: null,
  } as unknown as Parameters<typeof verificationReducer>[0];

  it('puts the BVN back when the second check picks it again', () => {
    let s = verificationReducer(onSecond, { type: 'UNCOMMIT_MULTI_ID_SLOT', payload: { step: 'id-input' } });
    expect(s.selectedIdType).toBe('nin');
    s = verificationReducer(s, { type: 'COMMIT_MULTI_ID_SLOT', payload: { nextStep: 'id-type' } });
    s = verificationReducer(s, { type: 'SELECT_ID_TYPE', payload: 'bvn' });
    expect(s.idNumber).toBe('22222222222');
  });

  it('does not give it to a different ID', () => {
    let s = verificationReducer(onSecond, { type: 'UNCOMMIT_MULTI_ID_SLOT', payload: { step: 'id-input' } });
    s = verificationReducer(s, { type: 'COMMIT_MULTI_ID_SLOT', payload: { nextStep: 'id-type' } });
    s = verificationReducer(s, { type: 'SELECT_ID_TYPE', payload: 'nin' });
    expect(s.idNumber).toBe('');
  });
});

describe('the workflow preview walks multi-ID as the live flow does (2026-12-02)', () => {
  const preview = readFileSync(new URL('./PreviewCapturePlaceholder.tsx', import.meta.url).pathname, 'utf8');

  it('commits a document ID on Continue, to the next ID or on after the last', () => {
    expect(preview).toMatch(/type: 'COMMIT_MULTI_ID_SLOT', payload: \{ nextStep: plan\.last \? next : 'id-type' \}/);
  });

  it('steps back into the last ID from the selfie, and back through the IDs from a document', () => {
    expect(preview).toMatch(/type: 'UNCOMMIT_MULTI_ID_SLOT'/);
    expect(preview).toMatch(/backFromCheckAction\('id-type', plan/);
  });

  it('reopens the last ID if a document stand-in opens with none picked', () => {
    expect(preview).toMatch(/useReopenEmptyCheck\(kind === 'document'\)/);
    expect(preview).toMatch(/if \(emptyCheck\) return null;/);
  });
});
