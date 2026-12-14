import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STABILITY_DURATION_MS } from '../../hooks/useDocumentDetection';

// The white line round the guide runs on the detector's own clock, the one
// that takes the photo, so it closes as the shot is taken (user, 2026-12-11;
// it used to follow a slower gate and the photo came first).
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url).pathname, 'utf8');

describe('the scan line', () => {
  it('runs from when the card went still to the shot', () => {
    expect(STABILITY_DURATION_MS).toBe(750);
    const hook = read('hooks/useDocumentDetection.ts');
    expect(hook).toContain('stableStartRef.current = now;\n      setSteadySince(now);');
    const overlay = read('components/viewfinder/DocumentScanOverlay.tsx');
    expect(overlay).toContain('(now - steadyNow) / Math.max(1, s.steady.ms)');
    const step = read('steps/DocumentCaptureStep.tsx');
    expect(step).toContain('steady={detection.detectorAvailable ? { since: detection.steadySince, ms: STABILITY_DURATION_MS } : undefined}');
  });
});
