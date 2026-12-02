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

export interface SelfieCaptureCheckResult {
  face: boolean | null;
  usable: boolean | null;
  problem: SelfieCaptureProblem | null;
}

export interface SelfieRetakeAdvice {
  problem: SelfieCaptureProblem;
  /** Whether Continue anyway is offered. */
  canContinue: boolean;
}

/** Retakes after which Continue anyway is always offered. */
export const MAX_FORCED_SELFIE_RETAKES = 2;

const MESSAGE_KEYS: Record<SelfieCaptureProblem, string> = {
  no_face: 'presence.check.noFace',
  blurry: 'presence.check.blurry',
  dark: 'presence.check.dark',
  small: 'presence.check.small',
};

/** PURE. What to ask, or null when the selfie is fine or nothing is known. `retakes`: the retakes the check already asked for. */
export function selfieRetakeAdvice(result: SelfieCaptureCheckResult | null, retakes: number): SelfieRetakeAdvice | null {
  if (!result?.problem) return null;
  return { problem: result.problem, canContinue: result.problem !== 'no_face' || retakes >= MAX_FORCED_SELFIE_RETAKES };
}

/** The words for a problem, from the flow's text catalogue (or the English default). */
export function selfieProblemMessage(problem: SelfieCaptureProblem, t: TextFn = defaultText): string {
  return t(MESSAGE_KEYS[problem]);
}
