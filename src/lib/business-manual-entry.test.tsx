// node:fs / node:path are declared in node-builtins.d.ts (no @types/node here).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  REGISTER_GAP_FALLBACK_FIELDS,
  businessCheckContinues,
  detailsRequirementsForCheck,
  isManualEntry,
  manualEntryChange,
} from './business-register-gap';
import { companyInfoFieldModes, requiredCompanyInfoFilled } from './business';
import { initialVerificationState, verificationReducer } from '../context/VerificationContext';
import { BusinessNotListedCard, BusinessSearchInsteadLink } from '../components/BusinessNotListed';
import { DEFAULT_TEXTS } from '../i18n/catalogue';
import { CUSTOMISABLE_KEYS } from '../i18n/customisable';
import type { WorkflowBusinessConfig } from '../types/business';

// ─── "Not in the registry?": the company typed in by choice ──────────────────
//
// The card under the search opens the full details form at once (no number
// entry screen). The check settles as `manual`: the registration number,
// registered name, address, incorporation date and company type are required,
// Continue goes on without asking the register, and going back to the search
// clears it all, the test-result pin included. The same cases run in the RN
// (__tests__/businessManualEntry.test.ts) and Flutter
// (test/business_manual_entry_test.dart) SDKs.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');
const MANUAL = { status: 'manual' as const, registerGapRequiredFields: null };

describe('the typed-in form', () => {
  const workflow = {
    country: 'SC',
    companyInfo: { address: 'optional', dateOfIncorporation: 'off', companyType: 'off', email: 'off' },
  } as unknown as WorkflowBusinessConfig;
  const base = { modes: companyInfoFieldModes(workflow), nameRequired: false };

  it('requires the fallback fields, whatever the workflow set for them', () => {
    expect(REGISTER_GAP_FALLBACK_FIELDS).toEqual(['registrationName', 'address', 'dateOfIncorporation', 'companyType']);
    const req = detailsRequirementsForCheck(base, MANUAL);
    expect(req.nameRequired).toBe(true);
    expect(req.modes.address).toBe('required');
    expect(req.modes.dateOfIncorporation).toBe('required');
    expect(req.modes.companyType).toBe('required');
    expect(req.modes.email).toBe('off');
    const filled = { ...initialVerificationState.business, address: '1 Main Street', dateOfIncorporation: '2020-01-01', companyType: 'Ltd' };
    expect(requiredCompanyInfoFilled(req.modes, filled)).toBe(true);
    expect(requiredCompanyInfoFilled(req.modes, { ...filled, companyType: ' ' })).toBe(false);
  });

  it('holds Continue on the registration number and the name as well', () => {
    const step = read('steps/BusinessDetailsStep.tsx');
    // The details screen's gate is the pick screen's (number, region, name) and more.
    expect(step).toMatch(/const pickValid =\s*!!product && numberValid && regionOk && \(!nameRequired \|\| registrationName\.trim\(\) !== ''\);/);
    expect(step).toMatch(/: pickValid &&/);
  });

  it('continues and shows no "could not find" note', () => {
    expect(isManualEntry('manual')).toBe(true);
    expect(isManualEntry('register_gap')).toBe(false);
    expect(businessCheckContinues('manual')).toBe(true);
    expect(read('components/BusinessCheckPanel.tsx')).toMatch(/check\.status === 'manual'\) \{\s*return null;/);
  });
});

describe('choosing it, and going back', () => {
  const apply = (on: boolean, state = initialVerificationState, isSandbox = true) => {
    const { details, check } = manualEntryChange(on, { sandboxOutcome: state.business.sandboxOutcome, isSandbox });
    const next = verificationReducer(state, { type: 'SET_BUSINESS_DETAILS', payload: details });
    return verificationReducer(next, { type: 'SET_BUSINESS_CHECK', payload: check });
  };

  it('settles the check as manual and pins not found outside production', () => {
    const on = apply(true);
    expect(on.businessCheck.status).toBe('manual');
    expect(on.business.sandboxOutcome).toBe('not_found');
    expect(apply(true, initialVerificationState, false).business.sandboxOutcome).toBeUndefined();
    const picked = verificationReducer(initialVerificationState, {
      type: 'SET_BUSINESS_DETAILS',
      payload: { sandboxOutcome: 'verified' },
    });
    expect(apply(true, picked).business.sandboxOutcome).toBe('verified');
  });

  it('back to the search clears the choice, the pin and the company typed in', () => {
    const typed = verificationReducer(apply(true), {
      type: 'SET_BUSINESS_DETAILS',
      payload: { registrationNumber: '123456', registrationName: 'Acme Holdings', address: '1 Main Street' },
    });
    const back = apply(false, typed);
    expect(back.businessCheck).toEqual({ ...initialVerificationState.businessCheck, ownershipPending: false });
    expect(back.business.sandboxOutcome).toBeUndefined();
    expect(back.business.registrationNumber).toBe('');
    expect(back.business.registrationName).toBe('');
  });

  it('never asks the register on Continue, and a number change keeps the choice', () => {
    const hook = read('hooks/useBusinessCheck.ts');
    expect(hook).toContain('const manual = isManualEntry(state.businessCheck.status);');
    expect(hook).toMatch(/\): Promise<BusinessCheckResult> => \{\s*if \(manual\) return \{ canContinue: true, company: null \};/);
    expect(hook).toMatch(/const reset = useCallback\(\(\) => \{\s*if \(manual\) return;/);
  });
});

describe('the business step', () => {
  it('opens the full form from the card under the search, never number entry', () => {
    const search = read('components/BusinessSearch.tsx');
    expect(search).toContain('<BusinessNotListedCard onClick={onManualEntry} />');
    expect(search).not.toContain('business.search.manualEntry');
    const step = read('steps/BusinessDetailsStep.tsx');
    expect(step).toContain("const phase = manual ? 'details' : stepPhase;");
    expect(step).toContain('onManualEntry={() => setManualEntry(true)}');
    expect(step).toMatch(/\{manual && \(\s*<BusinessSearchInsteadLink\s*onClick=\{\(\) => \{\s*setManualEntry\(false\);/);
    expect(read('lib/business-search.ts')).not.toContain('manualEntry');
  });

  it('draws the card as one button with a clear name', () => {
    const html = renderToStaticMarkup(<BusinessNotListedCard onClick={() => undefined} />);
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain('Not in the registry?');
    expect(html).toContain('Enter the details yourself.');
    // No corner rounder than the workflow's radius, no border.
    expect(html).toContain('rounded-xl');
    expect(html).not.toMatch(/rounded-(2xl|3xl)|border /);
  });

  it('leads back with the search box’s own words', () => {
    const html = renderToStaticMarkup(<BusinessSearchInsteadLink onClick={() => undefined} />);
    expect(html).toContain('Search by business name or registration number');
  });

  it('has its texts in the catalogue, customisable, and the old link is gone', () => {
    expect(DEFAULT_TEXTS['business.search.notListedTitle']).toBe('Not in the registry?');
    expect(DEFAULT_TEXTS['business.search.notListedBody']).toBe('Enter the details yourself.');
    expect(DEFAULT_TEXTS['business.search.placeholder']).toBe('Search by business name or registration number');
    expect(CUSTOMISABLE_KEYS.has('business.search.notListedTitle')).toBe(true);
    expect(CUSTOMISABLE_KEYS.has('business.search.notListedBody')).toBe(true);
    expect(DEFAULT_TEXTS['business.search.manualEntry']).toBeUndefined();
  });
});
