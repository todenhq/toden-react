import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  REGISTER_GAP_FALLBACK_FIELDS,
  businessCheckContinues,
  detailsRequirementsForCheck,
  registerGapRequiredFields,
  type RegisterGapField,
} from './business-register-gap';
import { companyInfoFieldModes, requiredCompanyInfoFilled } from './business';
import { businessSectionSteps, nextBusinessStep } from './business-application';
import { initialVerificationState, verificationReducer } from '../context/VerificationContext';
import type { WorkflowBusinessConfig } from '../types/business';

// ─── A company the register cannot find ──────────────────────────────────────
//
// A KYB `found: false` answer carries the company details to type in instead,
// and the flow continues: the details screen shows and requires each of them,
// and the documents step stays the workflow's own. Without that block
// `found: false` still stops the flow. The same cases run in the RN
// (__tests__/businessRegisterGap.test.ts) and Flutter
// (test/business_register_gap_test.dart) SDKs.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

const REQUIRED: RegisterGapField[] = ['registrationName', 'address', 'dateOfIncorporation', 'companyType'];
const NOT_FOUND = { checked: true, found: false, charged: false };
const GAP = { ...NOT_FOUND, registerGap: { requiredFields: REQUIRED } };

describe('registerGapRequiredFields', () => {
  it('reads the fields the server asks for', () => {
    expect(registerGapRequiredFields(GAP)).toEqual(REQUIRED);
    expect(registerGapRequiredFields({ registerGap: { requiredFields: ['taxId', 'taxId', 'website'] } })).toEqual([
      'taxId',
      'website',
    ]);
  });

  it('is null without the block (an older server)', () => {
    expect(registerGapRequiredFields(NOT_FOUND)).toBeNull();
    expect(registerGapRequiredFields({ registerGap: null })).toBeNull();
    expect(registerGapRequiredFields({ registerGap: [] })).toBeNull();
  });

  it('falls back when the list is empty, missing or names nothing it can show', () => {
    for (const registerGap of [{}, { requiredFields: [] }, { requiredFields: ['shoeSize', 7, 'toString'] }]) {
      expect(registerGapRequiredFields({ registerGap })).toEqual(REGISTER_GAP_FALLBACK_FIELDS);
    }
    expect(registerGapRequiredFields({ registerGap: { requiredFields: ['shoeSize', 'phone'] } })).toEqual(['phone']);
  });
});

describe('businessCheckContinues', () => {
  it('blocks only on not_found, so a remembered answer keeps its meaning', () => {
    expect(businessCheckContinues('not_found')).toBe(false);
    for (const status of ['register_gap', 'found', 'skipped', 'limit_reached', 'unavailable'] as const) {
      expect(businessCheckContinues(status)).toBe(true);
    }
  });
});

describe('the details screen after a register gap', () => {
  // The workflow had the address optional, the date and the company type off,
  // and the registered name not required.
  const workflow: WorkflowBusinessConfig = {
    country: 'SC',
    companyInfo: { address: 'optional', dateOfIncorporation: 'off', companyType: 'off', email: 'off' },
  };
  const base = { modes: companyInfoFieldModes(workflow), nameRequired: false };
  const gap = { status: 'register_gap' as const, registerGapRequiredFields: REQUIRED };
  const filled = {
    ...initialVerificationState.business,
    registrationName: 'Acme Holdings',
    address: '1 Main Street',
    dateOfIncorporation: '2020-01-01',
    companyType: 'Private company',
  };
  // The step's details-screen gate, as BusinessDetailsStep computes it.
  const valid = (values: typeof filled, req = detailsRequirementsForCheck(base, gap)) =>
    (!req.nameRequired || values.registrationName.trim() !== '') && requiredCompanyInfoFilled(req.modes, values);

  it('shows and requires every field asked for, even ones the workflow had off', () => {
    const req = detailsRequirementsForCheck(base, gap);
    expect(req.nameRequired).toBe(true);
    expect(req.modes.address).toBe('required');
    expect(req.modes.dateOfIncorporation).toBe('required');
    expect(req.modes.companyType).toBe('required');
    // Everything else keeps the workflow's own mode.
    expect(req.modes.email).toBe('off');
    expect(req.modes.website).toBe('optional');
  });

  it('holds Continue until each one is filled', () => {
    expect(valid(filled)).toBe(true);
    for (const field of REQUIRED) {
      expect(valid({ ...filled, [field]: '  ' })).toBe(false);
    }
    // Without the gap, the workflow alone decides: the off fields are not asked.
    expect(valid({ ...filled, dateOfIncorporation: '', companyType: '', registrationName: '' }, base)).toBe(true);
  });

  it('leaves the requirements alone for every other answer', () => {
    for (const status of ['idle', 'found', 'not_found', 'skipped', 'unavailable', 'limit_reached'] as const) {
      expect(detailsRequirementsForCheck(base, { status, registerGapRequiredFields: null })).toBe(base);
    }
    expect(detailsRequirementsForCheck(base, { status: 'register_gap' })).toBe(base);
  });

  it('is applied on the details screen only, before the validity gate', () => {
    const step = read('steps/BusinessDetailsStep.tsx');
    expect(step).toMatch(
      /phase === 'details'\s*\?\s*detailsRequirementsForCheck\(workflowRequirements, state\.businessCheck\)\s*:\s*workflowRequirements/,
    );
    expect(step).toContain('requiredCompanyInfoFilled(infoModes, state.business)');
  });
});

describe('the register check', () => {
  it('stores the fields on a gap and drops them when the company changes', () => {
    const gapState = verificationReducer(initialVerificationState, {
      type: 'SET_BUSINESS_CHECK',
      payload: { status: 'register_gap', checkedNumber: '123456', registerGapRequiredFields: REQUIRED },
    });
    expect(gapState.businessCheck.registerGapRequiredFields).toEqual(REQUIRED);
    expect(gapState.businessCheck.company).toBeNull();

    const hook = read('hooks/useBusinessCheck.ts');
    // A remembered answer is reused with its meaning, and a reset clears the fields.
    expect(hook).toContain('canContinue: businessCheckContinues(state.businessCheck.status)');
    expect(hook).toMatch(/status: 'idle',[\s\S]*registerGapRequiredFields: null/);
    // A gap continues; a not found without the block still stops.
    expect(hook).toMatch(/if \(requiredFields\) \{[\s\S]*status: 'register_gap'[\s\S]*canContinue: true/);
    expect(hook).toMatch(/status: 'not_found'[\s\S]*canContinue: false/);
  });
});

describe('the documents step', () => {
  it('stays the workflow’s own: no step unless the workflow asks for documents', () => {
    const documentsOff: WorkflowBusinessConfig = { country: 'SC', keyPeople: { enabled: true, collect: true } };
    expect(businessSectionSteps(documentsOff)).toEqual(['business-details', 'business-key-people']);
    expect(nextBusinessStep('business-details', { business: documentsOff })).toBe('business-key-people');
    // The config every step reads is the workflow's, with no swap for the gap.
    expect(read('context/VerificationConfigContext.tsx')).not.toMatch(/registerGap|business-register-gap/);
    expect(read('steps/BusinessDetailsStep.tsx')).toContain("nextBusinessStep('business-details', config)");
  });
});
