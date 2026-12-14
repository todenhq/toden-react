import type { DeviceHandoffPhase } from '../hooks/useDeviceHandoff';
import type { TextFn } from '../i18n/types';
import { handoffLeaveErrorMessage } from './handoff-leave-error';

// What the computer's "Use your phone instead" sheet
// (components/PhoneCaptureSheet.tsx) shows, and when it may be closed.
//
// While the phone has the link open, the work is happening there (user,
// 2026-12-12): the QR code, the code and the link give way to a large calm
// animation of the phone, and the sheet is locked (no drag, no Escape, no
// tap outside, no close). The one way out is "Use this computer instead",
// which asks first, then ends the phone's session for real
// (hooks/useDeviceHandoff.ts `release`): the phone shows that the
// verification moved back here, and nothing it sends afterwards counts.

/**
 * - `code`: the QR code, the short code and the link, before the phone opens
 *   it (and after it expires or fails, with a way to try again).
 * - `inUse`: the phone has it open; the animation, locked.
 * - `confirm`: "Stop on your phone?", still locked.
 * - `finished`: the phone finished the verification.
 */
export type PhoneSheetView = 'code' | 'inUse' | 'confirm' | 'finished';

/** PURE. The view for the handoff's phase and whether the person asked to stop on the phone. */
export function phoneSheetView(phase: DeviceHandoffPhase, confirming: boolean): PhoneSheetView {
  if (phase === 'submitted') return 'finished';
  if (phase === 'opened') return confirming ? 'confirm' : 'inUse';
  return 'code';
}

/** PURE. True while the phone has the flow: the sheet stays until the phone is done or ended from here. */
export function phoneSheetLocked(view: PhoneSheetView): boolean {
  return view === 'inUse' || view === 'confirm';
}

/** What ending the phone's session came to: ended, or why not, to show with a way to try again. */
export type PhoneEndOutcome = { ended: true } | { ended: false; error: string };

/**
 * Ends the phone's session from the computer ("Stop and continue here"),
 * through the handoff's own release (hooks/useDeviceHandoff.ts): the server
 * hands the verification back to this computer and the phone's session is
 * over. A release that could not be asked, or that the server refused (the
 * phone already did paid work), says why in the person's terms.
 */
export async function endPhoneSession(release: () => Promise<boolean>, t: TextFn): Promise<PhoneEndOutcome> {
  try {
    return (await release()) ? { ended: true } : { ended: false, error: t('handoff.leave.unresolved') };
  } catch (error) {
    return { ended: false, error: handoffLeaveErrorMessage(error, true, t) };
  }
}
