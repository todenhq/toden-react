// node:fs / node:path are declared in node-builtins.d.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// lib/test-result.ts builds the field; this pins every submission that has to
// carry it. A verify call without it compiles and quietly runs the real
// result, which is what a tester picked a result to avoid.
const SRC = join(new URL('..', import.meta.url).pathname);
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

describe('every verification submission carries the tester result pick', () => {
  it.each([
    ['steps/SubmittedStep.tsx', 1],
    ['steps/submit-business.ts', 2],
  ])('%s', (file, calls) => {
    const source = read(file);
    expect(source.match(/api\.verify\(/g)?.length).toBe(calls);
    expect(source.match(/testOutcomeField\(config\.serverConfig, state\.testOutcome\)/g)?.length).toBe(calls);
  });
});

describe('the switch is read only from what Core serves', () => {
  it('folds /config, the session snapshot, the flow config and the hosted snapshot', () => {
    expect(read('context/VerificationConfigContext.tsx')).toContain('servedTestResultPicker(res.testResultPicker)');
    expect(read('context/VerificationConfigContext.tsx')).toContain('servedTestResultPicker(serverConfig.testResultPicker, sessionTestResultPicker)');
    expect(read('Verification.tsx')).toContain('servedTestResultPicker(started.configSnapshot?.testResultPicker)');
    expect(read('Verification.tsx')).toContain('servedTestResultPicker(state.flow.config.testResultPicker)');
    expect(read('hosted/HostedFlow.tsx')).toContain('servedTestResultPicker(snap.testResultPicker)');
  });

  it('never takes it from the integrator', () => {
    expect(read('lib/workflow-merge.ts')).toContain("delete merged['testResultPicker']");
  });
});
