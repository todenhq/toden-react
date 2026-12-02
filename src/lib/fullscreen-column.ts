import type { VerificationStep } from '../types/config';

/**
 * The centred column a full-screen flow lays its header and step in on a
 * wide screen. The document camera gets a wider one: in the usual column its
 * feed was a small letterbox in the middle of the screen (user, 2026-12-02).
 * The feed is also held to the window's height (DocumentCaptureStep), so the
 * wider column never pushes the camera off a short screen.
 */
export function fullscreenColumnClass(step: VerificationStep): string {
  return step === 'document-capture' ? 'xl:mx-auto xl:w-full xl:max-w-5xl' : 'xl:mx-auto xl:w-full xl:max-w-2xl';
}
