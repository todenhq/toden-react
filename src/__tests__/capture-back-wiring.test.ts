// node:fs / node:path are declared in node-builtins.d.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// lib/capture-back.ts is tested beside its module; this pins the steps that
// have to USE it. A step that sends Back onto the capture with a plain step
// change compiles, and on a multi-ID flow lands on an empty capture screen.
const SRC = join(new URL('..', import.meta.url).pathname);
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

describe('Back from every step after the capture steps into the last ID', () => {
  it.each([
    'steps/BankAccountStep.tsx',
    'steps/ProofOfAddressStep.tsx',
    'steps/SupportingDocumentsStep.tsx',
    'steps/QuestionnaireStep.tsx',
    'steps/address/use-address-flow.ts',
  ])('%s', (file) => {
    expect(read(file)).toContain('backToStepAction(');
  });
});

describe('the selfie rule Back reads is the capture screens\' own', () => {
  it.each(['steps/ProofOfAddressStep.tsx', 'steps/QuestionnaireStep.tsx'])('%s', (file) => {
    expect(read(file)).toContain('captureLegBackStep(');
  });
});

describe('Go back after a refused submission steps into the last ID', () => {
  it('steps/SubmittedStep.tsx', () => {
    const src = read('steps/SubmittedStep.tsx');
    expect(src).toContain('goBackAfterRefusalAction(');
    expect(src).not.toMatch(/SET_STEP",\s*payload:\s*recoverTo/);
  });
});
