// Reading the server's selfie check into what the person is asked to do.
//
// After the selfie is uploaded, `POST /api/v1/selfie-capture/check` says
// whether the face comparison can read it, with the same face reader the
// verification uses (2026-11-30): a selfie it cannot read would be submitted,
// charged, and then held or declined, and the person sent to do it all again.
//
//   no_face   the reader found no face: the comparison would fail, so the
//             liveness step must be taken again (Continue is held back)
//   blurry    a face, but out of focus, too dark or too far away: asked to
//   dark      take it again, with Continue anyway (the comparison may still
//   small     work)
//   no_colour the selfie has no colour (an infrared or black and white
//             camera, 2026-12-09): the comparison against a colour ID and the
//             liveness review cannot work, so as no_face it is taken again
//
// Servers from 2026-12-09 say which in `reason` (add-only: the four kinds and
// `no_colour`, which wins); `problem` keeps the four kinds for older SDKs, and
// a colourless face there reads `dark`. `reason` is read first, and a reason
// this SDK does not know falls back to `problem`.
//
// After MAX_FORCED_SELFIE_RETAKES retakes the server still flags, Continue
// anyway is always offered, so a camera that never satisfies it cannot trap the
// person. A missing answer (an older server, a timeout) asks nothing.
//
// Mirrored word for word by the React Native (`lib/selfieCaptureCheck.ts`) and
// Flutter (`config/selfie_capture_check.dart`) SDKs. Pure; unit-tested. The
// words live in the text catalogue (`presence.check.*`), so a workflow can
// replace them.

import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

export type SelfieCaptureProblem = 'no_face' | 'blurry' | 'dark' | 'small';

/** Why a retake is asked: one of the four problems, or no colour in the picture. */
export type SelfieRetakeReason = SelfieCaptureProblem | 'no_colour';

export interface SelfieCaptureCheckResult {
  face: boolean | null;
  usable: boolean | null;
  problem: SelfieCaptureProblem | null;
  /** Whether the selfie shows colour. Absent from servers before 2026-12-09. */
  colour?: boolean | null;
  /** Why, from servers since 2026-12-09; any string, as a newer server may add one. */
  reason?: string | null;
}

export interface SelfieRetakeAdvice {
  problem: SelfieRetakeReason;
  /** Whether Continue anyway is offered. */
  canContinue: boolean;
}

/** Retakes after which Continue anyway is always offered. */
export const MAX_FORCED_SELFIE_RETAKES = 2;

const MESSAGE_KEYS: Record<SelfieRetakeReason, string> = {
  no_face: 'presence.check.noFace',
  blurry: 'presence.check.blurry',
  dark: 'presence.check.dark',
  small: 'presence.check.small',
  no_colour: 'general.camera.noColour',
};

/** The reasons that hold Continue back until the retakes run out. */
const HOLDS_CONTINUE: ReadonlySet<SelfieRetakeReason> = new Set<SelfieRetakeReason>(['no_face', 'no_colour']);

const isReason = (value: unknown): value is SelfieRetakeReason =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(MESSAGE_KEYS, value);

/** PURE. Why the check asks for a retake: `reason` when this SDK knows it, else `problem`. */
export function selfieRetakeReason(result: SelfieCaptureCheckResult | null): SelfieRetakeReason | null {
  if (!result) return null;
  if (isReason(result.reason)) return result.reason;
  const problem: unknown = result.problem;
  return isReason(problem) && problem !== 'no_colour' ? problem : null;
}

/**
 * PURE. What to ask, or null when the selfie is fine or nothing is known. `retakes`: the retakes the check already asked for.
 * `colourCheck`: false when the platform has switched the camera colour check
 * off (lib/camera-colour-switch.ts); a `no_colour` answer then asks for nothing.
 */
export function selfieRetakeAdvice(
  result: SelfieCaptureCheckResult | null,
  retakes: number,
  { colourCheck = true }: { colourCheck?: boolean } = {},
): SelfieRetakeAdvice | null {
  const problem = selfieRetakeReason(result);
  if (!problem) return null;
  if (problem === 'no_colour' && !colourCheck) return null;
  return { problem, canContinue: !HOLDS_CONTINUE.has(problem) || retakes >= MAX_FORCED_SELFIE_RETAKES };
}

/** The words for a problem, from the flow's text catalogue (or the English default). */
export function selfieProblemMessage(problem: SelfieRetakeReason, t: TextFn = defaultText): string {
  return t(MESSAGE_KEYS[problem]);
}
