import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fullscreenColumnClass } from './fullscreen-column';

// Full screen on a wide screen, the document camera's feed was a small
// letterbox in a 672px column (user, 2026-12-02).
describe('the full-screen column', () => {
  it('is wider for the document camera, and as before for every other step', () => {
    expect(fullscreenColumnClass('document-capture')).toContain('xl:max-w-5xl');
    expect(fullscreenColumnClass('id-type')).toContain('xl:max-w-2xl');
    expect(fullscreenColumnClass('liveness')).toContain('xl:max-w-2xl');
  });

  it('holds the camera to the window height, so a short screen is not overflowed', () => {
    const step = readFileSync(new URL('../steps/DocumentCaptureStep.tsx', import.meta.url).pathname, 'utf8');
    expect(step).toContain('maxWidth: "calc((100dvh - 21rem) * 1.6)"');
  });

  it('lines the header up with the step', () => {
    const modal = readFileSync(new URL('../components/VerificationModal.tsx', import.meta.url).pathname, 'utf8');
    expect(modal).toContain('column={fullscreenColumnClass(state.currentStep)}');
  });
});
