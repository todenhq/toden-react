// node:fs / node:path are declared in node-builtins.d.ts (no @types/node here).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  REGION_NOT_LISTED,
  federalRegion,
  regionAnswered,
  regionChange,
  regionFieldValue,
  regionSubmission,
} from './business-region';
import { manualEntryChange } from './business-register-gap';
import { initialVerificationState, verificationReducer } from '../context/VerificationContext';
import { BusinessRegionField } from '../components/BusinessRegionField';
import { DEFAULT_TEXTS } from '../i18n/catalogue';

// ─── "My state or region isn't listed", and the federal register note ────────
//
// The region select's last option opens the typed-in form (the `manual`
// check, no register asked on Continue) and the submission says
// `regionNotListed: true` with no `subdivisionCode`; a listed region sends
// `subdivisionCode` instead, and neither is sent without regions. A listed
// region or going back to the search clears it. A region whose code ends in
// `-FD` is named under the select. The same cases run in the RN
// (__tests__/businessRegionNotListed.test.ts) and Flutter
// (test/business_region_not_listed_test.dart) SDKs.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');
const CA = [
  { code: 'CA-ON', name: 'Ontario' },
  { code: 'CA-FD', name: 'Canada Federal Companies' },
];
const NOT_LISTED = "My state or region isn't listed";

/** The step's chooseRegion, through the reducer: "isn't listed" is the
 *  typed-in path first, then the region answer. */
function choose(value: string, state = initialVerificationState) {
  let next = state;
  if (value === REGION_NOT_LISTED) {
    const { details, check } = manualEntryChange(true, { sandboxOutcome: state.business.sandboxOutcome, isSandbox: true });
    next = verificationReducer(next, { type: 'SET_BUSINESS_DETAILS', payload: details });
    next = verificationReducer(next, { type: 'SET_BUSINESS_CHECK', payload: check });
  }
  return verificationReducer(next, { type: 'SET_BUSINESS_DETAILS', payload: regionChange(value) });
}

describe("choosing \"isn't listed\"", () => {
  it('opens the typed-in form, pinned not found, with no region', () => {
    const s = choose(REGION_NOT_LISTED, choose('CA-ON'));
    expect(s.businessCheck.status).toBe('manual');
    expect(s.business.sandboxOutcome).toBe('not_found');
    expect(s.business.regionNotListed).toBe(true);
    expect(s.business.subdivisionCode).toBe('');
    expect(regionFieldValue(s.business)).toBe(REGION_NOT_LISTED);
    expect(regionAnswered(CA, s.business)).toBe(true);
    // The typed-in form's Continue asks no register.
    expect(read('hooks/useBusinessCheck.ts')).toMatch(/if \(manual\) return \{ canContinue: true, company: null \};/);
  });

  it('is sent as regionNotListed with no subdivisionCode, and a region the other way round', () => {
    expect(regionSubmission(choose(REGION_NOT_LISTED).business)).toEqual({ regionNotListed: true });
    expect(regionSubmission(choose('CA-ON').business)).toEqual({ subdivisionCode: 'CA-ON' });
    expect(regionSubmission(initialVerificationState.business)).toEqual({});
    expect(read('steps/submit-business.ts')).toContain('...regionSubmission(state.business),');
  });

  it('a listed region chosen afterwards clears it, on the same form', () => {
    const s = choose('CA-ON', choose(REGION_NOT_LISTED));
    expect(s.business.regionNotListed).toBe(false);
    expect(s.business.subdivisionCode).toBe('CA-ON');
    expect(s.businessCheck.status).toBe('manual');
  });

  it('back to the search clears it', () => {
    const { details } = manualEntryChange(false, { sandboxOutcome: 'not_found', isSandbox: true });
    const back = verificationReducer(choose(REGION_NOT_LISTED), { type: 'SET_BUSINESS_DETAILS', payload: details });
    expect(back.business.regionNotListed).toBe(false);
    expect(regionAnswered(CA, back.business)).toBe(false);
  });

  it('a country change clears both, and no regions needs no answer', () => {
    expect(regionChange('')).toEqual({ subdivisionCode: '', regionNotListed: false });
    expect(regionAnswered([], initialVerificationState.business)).toBe(true);
    const step = read('steps/BusinessDetailsStep.tsx');
    expect(step).toContain("onPick={(value) => setDetails({ country: value, product: null, ...regionChange('') })}");
    expect(step).toContain('const regionOk = regionAnswered(regions, state.business);');
    expect(step).toMatch(/if \(value === REGION_NOT_LISTED && !manual\) setManualEntry\(true\);\s*setDetails\(regionChange\(value\)\);/);
  });
});

describe('the region field', () => {
  const field = (props: Partial<Parameters<typeof BusinessRegionField>[0]> = {}) =>
    renderToStaticMarkup(
      <BusinessRegionField country="CA" regions={CA} region="" onRegion={() => undefined} {...props} />,
    );

  it('offers "isn\'t listed" last, set apart, kept whatever the filter', () => {
    expect(read('components/BusinessRegionField.tsx')).toMatch(
      /\}\)\),\s*\{ value: REGION_NOT_LISTED, label: t\('business\.search\.regionNotListed'\), footer: true \},\s*\]/,
    );
    const select = read('components/UiSelect.tsx');
    expect(select).toContain('options.filter((o) => o.footer ||');
    expect(select).toContain('{o.footer && i > 0 && <div aria-hidden className="my-1.5 h-px bg-border" />}');
  });

  it('shows it as the chosen value', () => {
    // The closed field's label (the apostrophe escaped in markup).
    const shown = NOT_LISTED.replace("'", '&#x27;');
    expect(field({ notListed: true })).toContain(`<span class="flex-1 truncate">${shown}</span>`);
    expect(field()).not.toContain(shown);
  });

  it('names the federal register only when the list has one', () => {
    expect(federalRegion(CA)).toEqual(CA[1]);
    expect(field()).toContain('Federally incorporated? Choose Canada Federal Companies.');
    const states = [{ code: 'US-DE', name: 'Delaware' }];
    expect(federalRegion(states)).toBeNull();
    expect(field({ country: 'US', regions: states })).not.toContain('Federally incorporated');
  });

  it('has its texts in the catalogue', () => {
    expect(DEFAULT_TEXTS['business.search.regionNotListed']).toBe(NOT_LISTED);
    expect(DEFAULT_TEXTS['business.search.regionFederalHint']).toBe('Federally incorporated? Choose {name}.');
  });
});
