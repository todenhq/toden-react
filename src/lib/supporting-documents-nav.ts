import type { VerificationStep } from '../types/config';
import { captureLegBackStep, type LivenessStepConfig } from './liveness-step';

// Where the supporting-documents step's Back goes.
//
// Its own file rather than post-capture.ts: the forward chain and this
// backward one would otherwise be a cycle, and the SDK has had enough of
// those.

/**
 * The step BEFORE supporting documents: the capture screen the person came
 * through: the selfie when it ran for the last ID, else the ID screen.
 *
 * Proof of Address is deliberately absent. It used to be the answer, and since
 * 2026-09-22 it comes AFTER this step, so returning it here would walk the
 * applicant forwards.
 */
export function stepBeforeSupportingDocuments(
  config: LivenessStepConfig & {
    getIdTypeDefinition?: (idType: string, country?: string) => { requiresDocumentCapture?: boolean } | null;
  },
  state: { selectedIdType?: string | null; multiIdSlots?: ReadonlyArray<{ idType: string }> },
): VerificationStep {
  return captureLegBackStep(config, state);
}
