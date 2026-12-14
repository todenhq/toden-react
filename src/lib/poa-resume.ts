// ---------------------------------------------------------------------------
// The proof of address across a resumed session, or a phone's hand-back.
//
// The upload itself rides `mediaIds.proofOfAddress`. What the submission also
// sends with it, the document's kind (`proofOfAddressType`) and the country it
// is from (`proofOfAddressCountry`), used to live only in memory, so a
// document taken on a phone (lib/phone-capture.ts) or before a reload came
// back as an upload of no known kind. Both ride `data.proofOfAddress` now,
// only beside an upload; the file name stays out, like every preview artefact.
//
// Restored validate-and-drop: anything malformed restores nothing.
// ---------------------------------------------------------------------------

import type { VerificationState } from '../context/types';
import type { PoaDocumentType } from '../types/config';

const POA_KINDS: readonly PoaDocumentType[] = [
  'utility_bill',
  'bank_statement',
  'tenancy_agreement',
  'government_document',
  'other',
];

/** What session progress carries for the proof of address. */
export interface SavedProofOfAddress {
  documentType?: PoaDocumentType;
  country?: string;
}

type PoaFields = Pick<VerificationState, 'mediaIds' | 'poaDocumentType' | 'poaCountry'>;

/** The saved form, or undefined while no proof of address is uploaded. */
export function poaProgress(state: PoaFields): SavedProofOfAddress | undefined {
  if (!state.mediaIds.proofOfAddress) return undefined;
  const saved: SavedProofOfAddress = {
    ...(state.poaDocumentType ? { documentType: state.poaDocumentType } : {}),
    ...(state.poaCountry ? { country: state.poaCountry } : {}),
  };
  return Object.keys(saved).length > 0 ? saved : undefined;
}

/** The state fields a saved proof of address puts back; empty for anything malformed. */
export function restoredPoa(saved: unknown): Partial<Pick<VerificationState, 'poaDocumentType' | 'poaCountry'>> {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
  const { documentType, country } = saved as Record<string, unknown>;
  return {
    ...(POA_KINDS.includes(documentType as PoaDocumentType) ? { poaDocumentType: documentType as PoaDocumentType } : {}),
    ...(typeof country === 'string' && /^[A-Z]{2}$/.test(country) ? { poaCountry: country } : {}),
  };
}
