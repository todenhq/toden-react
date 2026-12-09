// node:fs / node:path are declared in node-builtins.d.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LIVENESS_FLAT_TINT, LIVENESS_SCRIM, LIVENESS_TINT, livenessScrimColour } from '../../lib/liveness-cutout';
import { RING_TRACK } from './WindowRing';

// The liveness camera brought in line with the document camera's redesign
// (2026-12-02, as the mobile SDKs): a black scrim round the window, the dark
// glass pills, a white line bed, the same tick for a step and for the selfie,
// the line breathing while no face is found, and the document camera's back
// and close. The light surround is kept only in a dark room, where it lights
// the face.

const SRC = join(new URL('../..', import.meta.url).pathname);
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

describe('the liveness camera', () => {
  const live = read('steps/liveness/LiveView.tsx');

  it("shows a passed step and the taken selfie with the document's tick, and no pass of light", () => {
    expect(live).toContain("{p.phase === 'challenge_passed' && <CapturedTick />}");
    expect(live).toMatch(/p\.phase === 'complete' && \(\s*<>\s*<div className="pointer-events-none absolute inset-0 bg-white animate-capture-flash" \/>\s*<CapturedTick \/>/);
    expect(live).not.toContain('liveness-scan');
    expect(read('globals.css')).not.toContain('liveness-scan');
  });

  it('says the selfie is taken, and holds no longer than the pass of light did', () => {
    expect(live).toContain("{p.phase === 'complete' ? t('presence.review.captured') : ''}");
    expect(read('steps/LivenessStep.tsx')).toContain('const SCAN_HOLD_MS = 150 + CAPTURED_TICK_MS + 100;');
  });

  it('breathes its line only while no face is found, never on a warning, still for reduced motion', () => {
    expect(live).toContain('const breathes = !!p.searching && !p.warning;');
    expect(read('steps/LivenessStep.tsx')).toContain("searching={phase === 'positioning' && !liveness.isFaceDetected}");
    const css = read('styles/liveness.css');
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*\{\s*\.verification-root \.liveness-ring-breathe \{\s*animation: none;/);
  });

  it('lies under the document camera’s black scrim, the light surround only in a dark room', () => {
    expect(LIVENESS_TINT).toBe(0.5);
    expect(LIVENESS_FLAT_TINT).toBe(0.62);
    expect(LIVENESS_SCRIM).toBe('#000000');
    expect(livenessScrimColour(true)).toBe('var(--background)');
    const frame = read('steps/liveness/ImmersiveFrame.tsx');
    expect(frame).toContain('backgroundColor: livenessScrimColour(dimRoom)');
    expect(frame).toContain('overflow-hidden bg-black');
  });

  it('draws its pills on the dark glass with white words, the warning mark amber', () => {
    const surfaces = read('steps/liveness/surfaces.tsx');
    expect(surfaces).toContain('border-[rgba(255,255,255,0.14)] bg-[rgba(12,14,22,0.62)]');
    expect(surfaces).toContain('text-[rgba(255,255,255,0.85)]');
    const pill = read('steps/liveness/InstructionPill.tsx');
    expect(pill).toContain('text-center text-base font-semibold text-white');
    expect(pill).toContain('text-[var(--verification-warning,#FFC107)]');
  });

  it('beds its line in white, red on a warning', () => {
    expect(RING_TRACK).toBe('rgba(255,255,255,0.35)');
    expect(live).toContain("p.warning || p.phase === 'failed' ? 'var(--destructive)'");
  });

  it("uses the document camera's back and close buttons", () => {
    const controls = read('steps/liveness/ImmersiveControls.tsx');
    expect(controls).toContain("import { BackButton, CloseButton } from '../../components/viewfinder/ImmersiveControls';");
    expect(controls).toContain('style={{ insetInlineStart: SIDE_MARGIN }}');
    expect(controls).not.toContain('bg-secondary');
  });

  it('draws the ready picture unboxed: 196 wide, its tick with no shadow', () => {
    const preview = read('steps/liveness/GesturePreview.tsx');
    expect(preview).toContain('width = 196,');
    expect(preview).not.toContain('shadow-lg');
  });
});
