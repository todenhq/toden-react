import type { VerificationStep, ProofOfAddressConfig, QuestionnaireConfig } from '../types/config';
import type { SubjectType, WorkflowBusinessConfig } from '../types/business';
import { hasSupportingDocumentsStep } from './supporting-documents';
import { hasProofOfAddressStep, stepAfterAddress } from './post-capture';
import type { BankAccountNavConfig } from './bank-account';
import { isBusinessFlow } from './business';
import { lastContactStep } from './contact-steps';
import { nextBusinessStep, prevBusinessStep } from './business-application';
import { captureLegBackStep, type LivenessStepConfig } from './liveness-step';

// Where the address-collection step goes next and back, split from the step
// component (200-line rule). Pure over config + the selected-ID facts, so the
// component stays a view.

/** The structural slice of config the navigation actually reads (house rule:
 *  helpers take fragments, never the whole props type). */
export interface AddressNavConfig extends BankAccountNavConfig, LivenessStepConfig {
  subjectType?: SubjectType;
  business?: WorkflowBusinessConfig;
  questionnaire?: QuestionnaireConfig;
  proofOfAddress?: ProofOfAddressConfig;
  supportingDocuments?: import('../types/config').SupportingDocumentsConfig;
  scope?: import('./scope').WorkflowScope;
  getIdTypeDefinition?: (idType: string) => { requiresDocumentCapture?: boolean } | null | undefined;
  emailVerification?: import('../types/config').EmailVerificationConfig;
  phoneVerification?: import('../types/config').PhoneVerificationConfig;
}

/** The step after address collection, or 'submit' when the flow ends here. */
export function addressNextStep(config: AddressNavConfig): VerificationStep | 'submit' {
  if (isBusinessFlow(config)) {
    const next = nextBusinessStep('address-collection', config);
    return next === 'submitted' ? 'submit' : next;
  }
  const next = stepAfterAddress(config);
  return next === 'submitted' ? 'submit' : next;
}

/** The step behind address collection, given what the flow actually ran. */
export function addressBackStep(
  config: AddressNavConfig,
  /** The ID being captured, and on a multi-ID flow the IDs committed. */
  state: { selectedIdType?: string | null; multiIdSlots?: ReadonlyArray<{ idType: string }> },
  /** `"CC/idType"` composites this attempt committed — [] on flows with no ID. */
  verifiedIds: string[] = [],
): VerificationStep {
  if (isBusinessFlow(config)) return prevBusinessStep('address-collection', config);
  // Supporting documents sit between the address document and the pin, so the
  // address section backs into them before Proof of Address.
  if (hasSupportingDocumentsStep(config.supportingDocuments, verifiedIds)) {
    return 'supporting-documents';
  }
  if (hasProofOfAddressStep(config.proofOfAddress)) return 'proof-of-address';
  // Address scope: there is no capture leg behind the address section — Back
  // lands on the contact section (or consent when none).
  if (config.scope === 'address') return lastContactStep(config);
  return captureLegBackStep(config, state);
}
