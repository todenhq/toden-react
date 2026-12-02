import { describe, expect, it } from 'vitest';
import { multiIdConfigFrom, multiIdPlan, multiIdSwitchedOff } from './multi-id';
import { mergeWorkflowConfig } from './workflow-merge';
import { verificationReducer, initialVerificationState } from '../context/VerificationContext';
import type { VerificationState } from '../context/types';

// A country entry's `multiId: false` runs an ordinary single-ID verification
// there; absent or true follows the workflow's multiId block.
const COUNTRIES = [
  { country: 'NG' },
  { country: 'GH', multiId: false },
  { country: 'KE', multiId: true },
];
const FLOW = { multiId: { count: 2, minPassed: 2 }, countries: COUNTRIES };
const SERVER_TYPES = [
  { country: 'NG', idType: 'nin' },
  { country: 'NG', idType: 'bvn' },
  { country: 'GH', idType: 'ghana-card' },
  { country: 'GH', idType: 'passport' },
  { country: 'KE', idType: 'national-id' },
  { country: 'KE', idType: 'passport' },
];
const FRESH = { multiIdSlotIndex: 0, multiIdSlots: [] };

const planIn = (country: string, state: Partial<VerificationState> = {}) =>
  multiIdPlan({ ...FLOW, country }, { ...FRESH, ...state }, SERVER_TYPES);

describe("a country's multiId switch", () => {
  it('survives the workflow merge on the country entry', () => {
    const merged = mergeWorkflowConfig(FLOW, {}) as { countries?: Array<{ country: string; multiId?: boolean }> };
    expect(merged.countries?.find((c) => c.country === 'GH')?.multiId).toBe(false);
    expect(merged.countries?.find((c) => c.country === 'KE')?.multiId).toBe(true);
  });

  it('turns the plan off in a country that switched it off', () => {
    expect(multiIdSwitchedOff({ ...FLOW, country: 'GH' })).toBe(true);
    expect(multiIdConfigFrom({ ...FLOW, country: 'GH' })).toBeNull();
    expect(planIn('GH')).toBeNull();
  });

  it('keeps the plan in a country that is on or says nothing', () => {
    expect(multiIdSwitchedOff({ ...FLOW, country: 'NG' })).toBe(false);
    expect(multiIdSwitchedOff({ ...FLOW, country: 'KE' })).toBe(false);
    expect(planIn('NG')).toMatchObject({ count: 2, index: 0, safeOptions: ['nin', 'bvn'] });
    expect(planIn('KE')).toMatchObject({ count: 2, index: 0, safeOptions: ['national-id', 'passport'] });
  });

  it('leaves a flow without a countries list to the block alone', () => {
    expect(multiIdPlan({ multiId: FLOW.multiId, country: 'NG' }, FRESH, SERVER_TYPES)).not.toBeNull();
  });
});

describe('switching country between a multi-ID and a single-ID country', () => {
  const at = (overrides: Partial<VerificationState>): VerificationState => ({
    ...initialVerificationState,
    ...overrides,
  });
  const plan = (state: VerificationState) =>
    multiIdPlan({ ...FLOW, country: state.selectedCountry ?? 'NG' }, state, SERVER_TYPES);

  it('flips the plan off and on with nothing committed', () => {
    let state = at({ selectedCountry: 'NG', selectedIdType: 'nin' });
    expect(plan(state)).not.toBeNull();
    state = verificationReducer(state, { type: 'SET_COUNTRY', payload: 'GH' } as never);
    expect(plan(state)).toBeNull();
    expect(state.selectedIdType).toBeNull();
    state = verificationReducer(state, { type: 'SET_COUNTRY', payload: 'NG' } as never);
    expect(plan(state)).toMatchObject({ index: 0, picked: [] });
  });

  it('clears a part-walked run on the way to a single-ID country', () => {
    const state = verificationReducer(
      at({ selectedCountry: 'NG', multiIdSlots: [{ idType: 'nin' }], multiIdSlotIndex: 1, idNumber: '123' }),
      { type: 'SET_COUNTRY', payload: 'GH' } as never,
    );
    expect(state.multiIdSlots).toEqual([]);
    expect(state.multiIdHeldSlots).toEqual([]);
    expect(state.multiIdSlotIndex).toBe(0);
    expect(state.idNumber).toBe('');
    expect(plan(state)).toBeNull();
  });

  it('does not leave IDs held behind a reopened first slot', () => {
    const state = verificationReducer(
      at({ selectedCountry: 'NG', multiIdSlots: [], multiIdHeldSlots: [{ idType: 'bvn' }], multiIdSlotIndex: 0 }),
      { type: 'SET_COUNTRY', payload: 'GH' } as never,
    );
    expect(state.multiIdHeldSlots).toEqual([]);
  });
});
