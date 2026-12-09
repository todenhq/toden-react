import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';

/**
 * The text key for each English document name the SDK knows: the curated
 * labels (utils/countries.ts), the generic names the server sends for the
 * types it grants in any country, and the names the resolver makes up from a
 * type's key ("Drivers License"). A name not listed (an acronym, an official
 * name, or a server label the SDK has never seen) is shown as it is.
 */
const DOCUMENT_NAME_KEYS: Record<string, string> = {
  Passport: 'selectDocument.name.passport',
  'International Passport': 'selectDocument.name.internationalPassport',
  // Both spellings: Core sent the US one before 2026-12-09.
  "Driver's Licence": 'selectDocument.name.driversLicense',
  "Driver's License": 'selectDocument.name.driversLicense',
  'Drivers Licence': 'selectDocument.name.driversLicenseNoApostrophe',
  'Drivers License': 'selectDocument.name.driversLicenseNoApostrophe',
  'National ID': 'selectDocument.name.nationalId',
  'Residence Card': 'selectDocument.name.residenceCard',
  "Voter's Card": 'selectDocument.name.votersCard',
  "Permanent Voter's Card": 'selectDocument.name.permanentVotersCard',
  "Voter's Card (PVC)": 'selectDocument.name.votersCardPvc',
  'Tax ID': 'selectDocument.name.taxId',
  'Virtual NIN (vNIN)': 'selectDocument.name.virtualNin',
  'Phone Number': 'selectDocument.name.phoneNumberTitle',
  'Phone number': 'selectDocument.name.phoneNumber',
  'NIN (phone number)': 'selectDocument.name.ninPhone',
  'NIN (Slip)': 'selectDocument.name.ninSlip',
  'BVN Premium': 'selectDocument.name.bvnPremium',
  // The full names Core's ID catalogue sends (kyc-core lib/documents/catalog-curated.ts).
  'Bank Verification Number (BVN)': 'selectDocument.name.bankVerificationNumber',
  'National Identification Number (NIN)': 'selectDocument.name.nationalIdentificationNumber',
  'Tax Identification Number (Tax ID)': 'selectDocument.name.taxIdentificationNumber',
  'Voter ID (EPIC)': 'selectDocument.name.voterIdEpic',
  'PAN (Permanent Account Number)': 'selectDocument.name.permanentAccountNumber',
};

// An ID the SDK names by its acronym alone ("NIN", "BVN"): English keeps the
// acronym; another language shows the full name translated, acronym kept
// ("Numéro d'identification national (NIN)"), since a bare acronym tells a
// reader in that language nothing.
const SHORT_NAMES: Readonly<Record<string, string>> = {
  BVN: 'Bank Verification Number (BVN)',
  NIN: 'National Identification Number (NIN)',
};

/** PURE. A document's name in the flow's language, when the SDK knows it. */
export function documentName(name: string, t: TextFn = defaultText): string {
  const full = SHORT_NAMES[name.trim()];
  if (full) {
    const translated = t(DOCUMENT_NAME_KEYS[full]!);
    return translated === full ? name : translated;
  }
  const key = DOCUMENT_NAME_KEYS[name.trim()];
  return key ? t(key) : name;
}
