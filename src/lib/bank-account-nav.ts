import type { VerificationStep } from '../types/config';
import { addressReturnStep, hasAddressCollectionStep, hasProofOfAddressStep, type AddressFlowFacts } from './post-capture';
import { hasSupportingDocumentsStep, verifiedIdsFromState } from './supporting-documents';
import { captureLegBackStep, type LivenessStepConfig } from './liveness-step';

// Where Back goes from the bank account step on a person's flow (a business
// flow walks its section order: business-application.ts). The bank step sits
// after the address section, so Back retraces what this flow actually ran:
// the address review, else supporting documents, else Proof of Address, else
// the selfie when it ran for the last ID, else the capture.

/** The config slice Back reads. */
export type BankAccountBackConfig = AddressFlowFacts & LivenessStepConfig & {
  supportingDocuments?: import('../types/config').SupportingDocumentsConfig;
  proofOfAddress?: import('../types/config').ProofOfAddressConfig;
  getIdTypeDefinition?: (idType: string) => { requiresDocumentCapture?: boolean } | null | undefined;
};

/** The step behind the bank account step on a person's flow. */
export function bankAccountBackStep(
  config: BankAccountBackConfig,
  state: { selectedCountry?: string | null; selectedIdType?: string | null; multiIdSlots?: Array<{ idType: string }> },
): VerificationStep {
  if (hasAddressCollectionStep(config.addressCollection)) return addressReturnStep(config);
  if (hasSupportingDocumentsStep(config.supportingDocuments, verifiedIdsFromState(state, config))) return 'supporting-documents';
  if (hasProofOfAddressStep(config.proofOfAddress)) return 'proof-of-address';
  return captureLegBackStep(config, state);
}
