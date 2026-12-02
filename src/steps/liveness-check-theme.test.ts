import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// "Checking your selfie" keeps a dark flow dark (user, 2026-12-02). The flow is
// held on its light palette while the camera lights the face; once the selfie
// is taken and being checked, the step releases that hold. The screen and the
// release read one condition, so they cannot drift apart.

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url).pathname, 'utf8');
const step = read('./LivenessStep.tsx');
const modal = read('../components/VerificationModal.tsx');
const hook = read('../components/use-liveness-light.ts');

describe('the selfie check screen and the light hold', () => {
  it('releases the light hold on the same condition that shows the screen', () => {
    expect(step).toMatch(/useReleaseLivenessLight\(checkingSelfie\)/);
    expect(step).toMatch(/if \(checkingSelfie\) \{\s*return \(\s*<SubmittingScreen/);
  });

  it('is wired to the modal, which clears the camera latch', () => {
    expect(modal).toMatch(/<LivenessLightReleaseContext\.Provider value=\{releaseLight\}>/);
    expect(hook).toMatch(/releaseLight = useCallback\(\(\) => setCameraShown\(false\), \[\]\)/);
  });
});
