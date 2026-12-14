import type { HandoffSessionStatusResponse, PhoneCaptureHandBack } from '../services/api';
import type { VerificationAction } from '../context/types';
import { resumableProgress } from './app-country';

// "Use your phone instead" at a capture step. PURE rules, shared by the
// computer's offer (components/PhoneCaptureOffer.tsx) and the phone's end of it
// (hosted/PhoneHandBack.tsx).
//
// It is the same phone session the QR gate before the flow mints, started
// mid-flow: the server copies this attempt's saved progress onto it, so the
// phone opens on the step the computer is on, and `handBack` says which
// capture steps the phone takes and what happens after them:
//   - the ID document: the phone takes the photos and gives the flow back.
//     The computer's poll answers `returned` with the phone's progress and the
//     computer carries on from the next step, without a reload.
//   - the document steps (proof of address, company documents, supporting
//     documents): the same as the ID. Their uploads ride the progress as
//     media ids (lib/session-progress.ts), so the computer shows them on the
//     step's own pages and submits them.
//   - the selfie (liveness): the phone finishes the verification. Its
//     recording and the record of how the selfie was taken exist only on the
//     device that took it (lib/liveness-resume.ts drops a selfie restored
//     without them), so handing that back would weaken the check.

/** The steps a phone can take for the computer. */
export type PhoneCaptureStep = PhoneCaptureHandBack['steps'][number];

/** The steps whose photos or files the phone takes and gives back to the computer. */
const RETURNING_STEPS: readonly PhoneCaptureStep[] = [
  'document-capture',
  'proof-of-address',
  'business-documents',
  'supporting-documents',
];

/** What the computer asks the phone to do at this step, or null where the phone is not offered. */
export function handBackFor(step: string): PhoneCaptureHandBack | null {
  const returning = RETURNING_STEPS.find((candidate) => candidate === step);
  if (returning) return { steps: [returning], after: 'return' };
  if (step === 'liveness') return { steps: ['liveness'], after: 'finish' };
  return null;
}

/** The step's line under the offer and in the sheet (i18n/groups/handoff.ts). */
const DESCRIPTION_KEYS: Record<PhoneCaptureStep, string> = {
  'document-capture': 'handoff.capture.description.document',
  liveness: 'handoff.capture.description.liveness',
  'proof-of-address': 'handoff.capture.description.proofOfAddress',
  'business-documents': 'handoff.capture.description.businessDocuments',
  'supporting-documents': 'handoff.capture.description.supportingDocuments',
};

/** The text key that says what the phone does at this step. */
export function phoneCaptureDescriptionKey(step: PhoneCaptureStep): string {
  return DESCRIPTION_KEYS[step];
}

export interface PhoneCaptureOfferContext {
  /** A desktop or laptop (lib/device.ts): never offered on a phone or tablet. */
  desktop: boolean;
  /** The workflow's or the integrator's handoff switch; only `false` turns it off. */
  deviceHandoff?: boolean;
  /** The builder's live preview never mints a session. */
  previewMode?: boolean;
  /** This flow is itself a capture phone's: it must not hand off again. */
  onCapturePhone: boolean;
  /** The attempt this flow runs in; the phone's session is bound to it. */
  sessionId: string | null;
}

/** Whether the computer offers "Use your phone instead" here. */
export function phoneCaptureOffered(context: PhoneCaptureOfferContext): boolean {
  return (
    context.desktop &&
    context.deviceHandoff !== false &&
    context.previewMode !== true &&
    !context.onCapturePhone &&
    Boolean(context.sessionId)
  );
}

/**
 * Phone side: whether the flow has left the steps it took for the computer and
 * should give the flow back now. Only after it has been on one of them: the
 * flow opens on its first screen and moves to the saved step a moment later.
 */
export function phoneHandsBack(
  handBack: PhoneCaptureHandBack | null | undefined,
  currentStep: string,
  reachedCapture: boolean,
): boolean {
  if (!handBack || handBack.after !== 'return' || !reachedCapture) return false;
  return !(handBack.steps as string[]).includes(currentStep);
}

/** Phone side: whether this step is one the computer asked the phone to take. */
export function isHandBackStep(handBack: PhoneCaptureHandBack | null | undefined, step: string): boolean {
  return Boolean(handBack && (handBack.steps as string[]).includes(step));
}

// ─── The phone is locked to the step it was scanned for (user, 2026-12-12) ──
//
// "This scanning should be locked to only the step it was scanned for." A
// returning phone opens on exactly that step and never shows an earlier one:
// not the welcome, consent, the ID or the selfie, even where the progress it
// restored lacks their evidence. The computer holds that evidence and submits
// it (a selfie restored without its recording is dropped here, lib/liveness-
// resume.ts, and used to send the phone back to the selfie). Continue hands
// the flow back with the next step; Back from the step's first screen hands
// it back too, leaving the computer on the same step. Liveness (`finish`)
// runs the rest of the flow on the phone, as before.

/** Where a returning phone is held: its step and the steps that come after it. */
export interface PhoneStepLock {
  step: PhoneCaptureStep;
  /**
   * The flow's steps after `step`, the only ones the phone may move on to
   * (and then it gives the flow back). Any other move is refused: the steps
   * before it, and any step this flow's order does not hold.
   */
  after: readonly string[];
  /** Set when the phone tried to leave backwards: it gives the flow back instead. */
  backedOut?: boolean;
}

/** PURE. The step a returning phone opens on, or null for any other flow. */
export function phoneOpeningStep(handBack: PhoneCaptureHandBack | null | undefined): PhoneCaptureStep | null {
  if (!handBack || handBack.after !== 'return') return null;
  return handBack.steps[0] ?? null;
}

/** PURE. The lock for a returning phone in a flow of `order`, or null for any other flow. */
export function phoneStepLockFor(
  handBack: PhoneCaptureHandBack | null | undefined,
  order: readonly string[],
): PhoneStepLock | null {
  const step = phoneOpeningStep(handBack);
  if (!step) return null;
  const at = order.indexOf(step);
  return { step, after: at >= 0 ? order.slice(at + 1) : [] };
}

/** PURE. Whether two locks hold the phone on the same step with the same steps before it. */
export function sameStepLock(a: PhoneStepLock | null | undefined, b: PhoneStepLock | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  return a.step === b.step && a.after.length === b.after.length && a.after.every((step, i) => step === b.after[i]);
}

/**
 * PURE. True when a move from `from` to `to` would take a locked phone
 * anywhere but on: back to an earlier step, or to one its flow does not hold.
 * The end of the flow (`submitted`) counts as on: the phone gives the flow
 * back before it is shown, and the computer submits.
 */
export function leavesLockBackwards(lock: PhoneStepLock | null | undefined, from: string, to: string): boolean {
  if (!lock || from === to || to === lock.step || to === 'submitted') return false;
  return !lock.after.includes(to);
}

type RestoreAction = Extract<VerificationAction, { type: 'RESTORE_PROGRESS' }>;

/**
 * PURE. How a returning phone restores the computer's progress: always on its
 * own step (`openOn`), with the computer's progress where it still fits this
 * flow, else with none. Null for any other flow, which restores as before.
 */
export function phoneOpeningRestore(
  handBack: PhoneCaptureHandBack | null | undefined,
  progress: RestoreAction['payload'] | null | undefined,
  config: { countries?: Array<{ country: string }> },
  flow: RestoreAction['flow'],
): RestoreAction | null {
  const step = phoneOpeningStep(handBack);
  if (!step) return null;
  const payload = progress && resumableProgress(progress, config) ? progress : {};
  return { type: 'RESTORE_PROGRESS', payload, flow, openOn: step };
}

// ─── The computer takes it back (user, 2026-12-12) ─────────────────────────
//
// "Use this computer instead" on the computer's sheet ends the phone's
// session (lib/phone-capture-sheet.ts). The phone reads its own session's
// lifecycle and, once the server says the computer took it back, shows that
// it ended (hosted/PhoneHandBack.tsx). The server refuses anything the phone
// sends afterwards.

/** How often a capture phone reads whether the computer took the verification back. */
export const PHONE_END_POLL_MS = 4000;

/** PURE. True when the phone's own session says the computer took the verification back. */
export function phoneSessionEnded(status: Pick<HandoffSessionStatusResponse, 'continuedOnComputer'> | null | undefined): boolean {
  return status?.continuedOnComputer === true;
}
