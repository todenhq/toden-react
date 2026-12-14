// node:fs / node:path are declared in node-builtins.d.ts (no @types/node here).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { detailsRequirementsForCheck, registerRecordNoteShown } from './business-register-gap';
import { companyInfoFieldModes } from './business';
import { BusinessNumberFields } from '../components/BusinessNumberFields';
import { BusinessCompanyInfoFields } from '../components/BusinessCompanyInfoFields';
import { DateField, isFutureIsoDate } from '../components/DateField';
import type { CompanyInfoField, CompanyInfoMode } from '../types/business';

// ─── The full details form: labels, the register note and the date ──────────
//
// One label convention on the whole business details step (user decision
// 2026-12-10): no red asterisk anywhere; a required field has a plain label
// (and aria-required on its box), an optional one the "Optional" tag. The
// "checked against the registry record" line is hidden when nothing came from
// a register, and a date of incorporation after today cannot be picked and
// holds Continue. The same cases run in the RN
// (__tests__/businessDetailsForm.test.ts) and Flutter
// (test/business_details_form_test.dart) SDKs.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');
const ASTERISK = /text-destructive"> \*|> \*</;
const OPTIONAL = '<span class="ms-2 inline-flex items-center rounded-full border border-border bg-secondary px-1.5 py-px align-middle text-[11px] font-medium leading-4 text-secondary-foreground">Optional</span>';

const numberFields = (nameRequired: boolean, isTin = false) =>
  renderToStaticMarkup(
    <BusinessNumberFields
      isTin={isTin}
      number="123456"
      numberValid
      formatError={null}
      tip={null}
      placeholder=""
      name=""
      showName
      nameRequired={nameRequired}
      onNumber={() => undefined}
      onName={() => undefined}
    />,
  );

const labelOf = (html: string, id: string) => {
  const match = new RegExp(`<label[^>]*for="${id}"[^>]*>(.*?)</label>`).exec(html);
  return match?.[1] ?? '';
};

const ONLY_ADDRESS: Record<CompanyInfoField, CompanyInfoMode> = {
  address: 'required',
  email: 'off',
  phone: 'off',
  website: 'off',
  dateOfIncorporation: 'off',
  taxId: 'off',
  vatNumber: 'off',
  companyType: 'off',
  natureOfBusiness: 'off',
};
const VALUES = {
  address: '',
  email: '',
  phone: '',
  website: '',
  dateOfIncorporation: '',
  taxId: '',
  vatNumber: '',
  companyType: '',
  natureOfBusiness: '',
};
const companyInfo = (showRegisterNote?: boolean) =>
  renderToStaticMarkup(
    <BusinessCompanyInfoFields
      values={VALUES}
      modes={ONLY_ADDRESS}
      emailValid
      showRegisterNote={showRegisterNote}
      onChange={() => undefined}
    />,
  );

const inputOf = (html: string, id: string) => new RegExp(`<input[^>]*id="${id}"[^>]*>`).exec(html)?.[0] ?? '';

describe('the field labels', () => {
  const base = { modes: companyInfoFieldModes(undefined), nameRequired: false };

  it('are plain when required, on the typed-in path and on a register gap, with aria-required', () => {
    for (const check of [
      { status: 'manual' as const, registerGapRequiredFields: null },
      { status: 'register_gap' as const, registerGapRequiredFields: ['registrationName' as const, 'address' as const] },
    ]) {
      const { nameRequired } = detailsRequirementsForCheck(base, check);
      const html = numberFields(nameRequired);
      expect(labelOf(html, 'registrationNumber')).toBe('Registration number');
      expect(labelOf(html, 'registrationName')).toBe('Registered business name');
      expect(inputOf(html, 'registrationNumber')).toContain('aria-required="true"');
      expect(inputOf(html, 'registrationName')).toContain('aria-required="true"');
      expect(html).not.toMatch(ASTERISK);
    }
    expect(labelOf(numberFields(true, true), 'registrationNumber')).toBe('TIN');
  });

  it('say "Optional" when the name is not required', () => {
    const { nameRequired } = detailsRequirementsForCheck(base, { status: 'found', registerGapRequiredFields: null });
    const html = numberFields(nameRequired);
    expect(labelOf(html, 'registrationName')).toBe(`Registered business name${OPTIONAL}`);
    expect(inputOf(html, 'registrationName')).not.toContain('aria-required');
    // The number is always required.
    expect(labelOf(html, 'registrationNumber')).toBe('Registration number');
  });

  it('are plain for a required company field, "Optional" tag for an optional one, never an asterisk', () => {
    const html = renderToStaticMarkup(
      <BusinessCompanyInfoFields
        values={VALUES}
        modes={{ ...ONLY_ADDRESS, taxId: 'optional' }}
        emailValid
        onChange={() => undefined}
      />,
    );
    expect(labelOf(html, 'company-address')).toBe('Registered address');
    expect(inputOf(html, 'company-address')).toContain('aria-required="true"');
    expect(labelOf(html, 'company-taxId')).toContain(OPTIONAL);
    expect(inputOf(html, 'company-taxId')).not.toContain('aria-required');
    expect(html).not.toMatch(ASTERISK);
  });

  it('leave no asterisk anywhere on the step', () => {
    for (const file of [
      'components/BusinessNumberFields.tsx',
      'components/BusinessCompanyInfoFields.tsx',
      'components/CompanyTypeField.tsx',
      'components/BusinessRegionField.tsx',
      'components/BusinessContactEmailField.tsx',
      'steps/BusinessDetailsStep.tsx',
    ]) {
      expect(read(file), file).not.toMatch(/> \*</);
    }
  });
});

describe('the "checked against the registry record" line', () => {
  const LINE = 'We verify these details against the official registry record.';

  it('is hidden on the typed-in path and a register gap, and shown everywhere else', () => {
    expect(registerRecordNoteShown('manual')).toBe(false);
    expect(registerRecordNoteShown('register_gap')).toBe(false);
    for (const status of ['found', 'skipped', 'unavailable', 'limit_reached', 'idle'] as const) {
      expect(registerRecordNoteShown(status)).toBe(true);
    }
    expect(companyInfo(registerRecordNoteShown('found'))).toContain(LINE);
    expect(companyInfo(registerRecordNoteShown('manual'))).not.toContain(LINE);
    expect(companyInfo(registerRecordNoteShown('register_gap'))).not.toContain(LINE);
  });

  it('follows the check on the details screen', () => {
    expect(read('steps/BusinessDetailsStep.tsx')).toContain(
      'showRegisterNote={registerRecordNoteShown(state.businessCheck.status)}',
    );
  });
});

describe('a date of incorporation after today', () => {
  const today = new Date(2026, 11, 10, 23, 59);

  it('is in the future only when it is a real day after today', () => {
    expect(isFutureIsoDate('2026-12-17', today)).toBe(true);
    expect(isFutureIsoDate('2026-12-10', today)).toBe(false);
    expect(isFutureIsoDate('2020-01-01', today)).toBe(false);
    expect(isFutureIsoDate('', today)).toBe(false);
    expect(isFutureIsoDate('not a date', today)).toBe(false);
  });

  it('holds Continue', () => {
    const step = read('steps/BusinessDetailsStep.tsx');
    expect(step).toMatch(
      /const incorporationDateValid =\s*infoModes\.dateOfIncorporation === 'off' \|\| !isFutureIsoDate\(state\.business\.dateOfIncorporation\);/,
    );
    expect(step).toContain('companyInfoComplete && incorporationDateValid');
  });

  it('cannot be picked, and shows in the error colour if already held', () => {
    const fields = read('components/BusinessCompanyInfoFields.tsx');
    expect(fields).toContain('max={new Date()}');
    expect(fields).toContain('invalid={isFutureIsoDate(value)}');
    expect(read('components/DateField.tsx')).toContain('{...(max ? { endMonth: max, disabled: { after: max } } : {})}');
    const field = (invalid: boolean) =>
      renderToStaticMarkup(<DateField inputId="d" value="2026-12-17" max={today} invalid={invalid} onChange={() => undefined} />);
    expect(field(true)).toContain('aria-invalid="true"');
    expect(field(true)).toContain('border-destructive');
    expect(field(false)).not.toContain('border-destructive');
  });
});
