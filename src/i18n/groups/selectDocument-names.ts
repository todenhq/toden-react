import type { TextEntry } from '../types';

/**
 * The names of the documents the SDK knows (utils/countries.ts, and the
 * generic types the server grants in any country), shown wherever a document
 * is named, and the checks on a typed ID number (utils/validators.ts).
 * lib/document-names.ts maps each English name to its key. Acronyms and
 * official names (BVN, NIN, SSNIT, Ghana Card, CNI) are not translated.
 */
export const SELECT_DOCUMENT_NAME_TEXTS: TextEntry[] = [
  { key: 'selectDocument.name.document', label: 'Document name: any document', default: 'Document' },
  { key: 'selectDocument.name.passport', label: 'Document name: passport', default: 'Passport' },
  {
    key: 'selectDocument.name.internationalPassport',
    label: 'Document name: international passport',
    default: 'International Passport',
  },
  { key: 'selectDocument.name.driversLicense', label: "Document name: driver's licence", default: "Driver's Licence" },
  {
    key: 'selectDocument.name.driversLicenseNoApostrophe',
    label: "Document name: driver's licence (generic)",
    default: 'Drivers Licence',
  },
  { key: 'selectDocument.name.nationalId', label: 'Document name: national ID', default: 'National ID' },
  { key: 'selectDocument.name.residenceCard', label: 'Document name: residence card', default: 'Residence Card' },
  { key: 'selectDocument.name.votersCard', label: "Document name: voter's card", default: "Voter's Card" },
  {
    key: 'selectDocument.name.permanentVotersCard',
    label: "Document name: permanent voter's card",
    default: "Permanent Voter's Card",
  },
  { key: 'selectDocument.name.votersCardPvc', label: "Document name: voter's card (PVC)", default: "Voter's Card (PVC)" },
  { key: 'selectDocument.name.taxId', label: 'Document name: tax ID', default: 'Tax ID' },
  { key: 'selectDocument.name.virtualNin', label: 'Document name: virtual NIN', default: 'Virtual NIN (vNIN)' },
  { key: 'selectDocument.name.phoneNumberTitle', label: 'Document name: phone number', default: 'Phone Number' },
  { key: 'selectDocument.name.phoneNumber', label: 'ID number field: phone number', default: 'Phone number' },
  { key: 'selectDocument.name.ninPhone', label: 'Document name: NIN by phone number', default: 'NIN (phone number)' },
  { key: 'selectDocument.name.ninSlip', label: 'Document name: NIN slip', default: 'NIN (Slip)' },
  { key: 'selectDocument.name.bvnPremium', label: 'Document name: BVN Premium', default: 'BVN Premium' },
  { key: 'selectDocument.name.bankVerificationNumber', label: 'Document name: Bank Verification Number (BVN)', default: 'Bank Verification Number (BVN)' },
  { key: 'selectDocument.name.nationalIdentificationNumber', label: 'Document name: National Identification Number (NIN)', default: 'National Identification Number (NIN)' },
  { key: 'selectDocument.name.taxIdentificationNumber', label: 'Document name: Tax Identification Number (Tax ID)', default: 'Tax Identification Number (Tax ID)' },
  { key: 'selectDocument.name.voterIdEpic', label: 'Document name: Voter ID (EPIC)', default: 'Voter ID (EPIC)' },
  { key: 'selectDocument.name.permanentAccountNumber', label: 'Document name: PAN (Permanent Account Number)', default: 'PAN (Permanent Account Number)' },
  { key: 'selectDocument.idType.groupLabel', label: 'ID type: list name read aloud', default: 'Identification document type' },
  {
    key: 'selectDocument.validation.required',
    label: 'ID number check: empty',
    default: 'ID number is required',
  },
  {
    key: 'selectDocument.validation.digitsOnly',
    label: 'ID number check: digits only',
    default: '{label} must contain only digits',
    placeholders: ['label'],
  },
  {
    key: 'selectDocument.validation.digitsExact',
    label: 'ID number check: exact length',
    default: '{label} must be exactly {count} digits',
    placeholders: ['label', 'count'],
  },
  {
    key: 'selectDocument.validation.format',
    label: 'ID number check: format, with an example',
    default: 'Invalid {label} format (e.g. {example})',
    placeholders: ['label', 'example'],
  },
  {
    key: 'selectDocument.validation.phoneDigitsOnly',
    label: 'ID number check: phone number digits only',
    default: 'Phone number must contain only digits',
  },
  {
    key: 'selectDocument.validation.ngPhone',
    label: 'ID number check: Nigerian mobile number',
    default: 'Enter a Nigerian mobile number, for example 08031234567',
  },
  {
    key: 'selectDocument.validation.vninLength',
    label: 'ID number check: vNIN length',
    default: 'vNIN must be exactly 16 characters',
  },
];
