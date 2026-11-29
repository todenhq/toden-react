import type { VerificationStep } from '../types/config';
import type { VerificationAction } from '../context/types';
import { multiIdEvidenceStep } from './multi-id';
import type { RefusedIdCheck } from './submit-recovery';

// How Back from a step after the capture (Proof of Address, supporting
// documents, the address section, bank account, questionnaire) reaches the
// capture screen.
//
// A multi-ID flow commits every ID on the way out of its capture, which clears
// the working capture. A plain step change back onto the capture screen then
// shows an empty screen with no ID picked. Back instead steps INTO the last
// ID: its slot is popped and its captures restored, exactly as Back from the
// selfie does.

/** The ID-type facts this reads. */
export interface CaptureBackConfig {
  getIdTypeDefinition?: (idType: string) => { requiresDocumentCapture?: boolean } | null | undefined;
}

/** The dispatch that takes Back to `step` from a step after the capture. */
export function backToStepAction(
  step: VerificationStep,
  config: CaptureBackConfig,
  state: { multiIdSlots?: ReadonlyArray<{ idType: string }> },
): VerificationAction {
  const lastSlot = state.multiIdSlots?.[state.multiIdSlots.length - 1];
  if (lastSlot && (step === 'document-capture' || step === 'id-input')) {
    return {
      type: 'UNCOMMIT_MULTI_ID_SLOT',
      payload: { step: multiIdEvidenceStep(config.getIdTypeDefinition?.(lastSlot.idType)) },
    };
  }
  return { type: 'SET_STEP', payload: step };
}

/**
 * The dispatch for Go back after a refused submission (lib/submit-recovery.ts
 * picks `step`).
 *
 * A refusal over a document photo (`invalid_media`) aims at the capture. On a
 * multi-ID flow every ID is committed by then, so a plain step change opened an
 * empty capture. When the refusal names the ID (`refused`: its place in the
 * submission's ID checks and the side), THAT ID is reopened on its camera for
 * the refused side, the IDs before it stay committed and the ones after it are
 * held until it is committed again. A refusal naming no ID (a server from
 * before it named one) reopens the LAST ID with its captures, as Back onto the
 * capture does, and the applicant can step Back from there.
 */
export function goBackAfterRefusalAction(
  step: VerificationStep,
  config: CaptureBackConfig,
  state: { multiIdSlots?: ReadonlyArray<{ idType: string }> },
  refused: RefusedIdCheck | null = null,
): VerificationAction {
  const slot = refused ? state.multiIdSlots?.[refused.index] : undefined;
  if (refused && slot && step === 'document-capture') {
    return {
      type: 'REOPEN_MULTI_ID_SLOT',
      payload: {
        index: refused.index,
        side: refused.side,
        step: multiIdEvidenceStep(config.getIdTypeDefinition?.(slot.idType)),
      },
    };
  }
  return backToStepAction(step, config, state);
}
