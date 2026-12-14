import type { ResubmitConfig } from '../lib/resubmit';
import type { ButtonHTMLAttributes } from 'react';
import type { SdkTrustAttribution } from '../services/api';
import type { WorkflowTexts } from '../i18n/types';

import type { VerificationSubmission, VerificationError, VerificationResult } from './verification';

// ---------------------------------------------------------------------------
// Supported countries & ID types
// ---------------------------------------------------------------------------

/** The curated countries with LOCAL ID-type definitions (labels, digits/pattern
 *  validation). Kept for compile-time ergonomics — autocomplete and per-country
 *  `idTypes` narrowing. */
export type SupportedCountry = 'NG' | 'GH' | 'KE' | 'ZA' | 'CI';

/**
 * Any ISO-2 country code. Individual KYC is no longer limited to the curated
 * five — the server verifies generic document types (`passport`,
 * `drivers-license`, `national-id`) in any country via Document Intelligence,
 * and supplies the display metadata (label, capture requirements, scan sides)
 * in its idTypes payload. The `(string & {})` keeps the curated literals in
 * autocomplete while still accepting any code.
 */
export type AnyCountry = SupportedCountry | (string & {});

export type NigeriaIdType = 'bvn' | 'bvn-premium' | 'nin' | 'vnin' | 'tax-id' | 'phone-number' | 'nin-phone' | 'nin-slip' | 'passport' | 'drivers-license' | 'pvc';
export type GhanaIdType = 'ghana-card' | 'voters' | 'drivers-license' | 'ssnit' | 'passport';
export type KenyaIdType = 'national-id' | 'passport';
export type SouthAfricaIdType = 'national-id';
export type IvoryCoastIdType = 'cni' | 'residence-card';

export type IdType =
  | NigeriaIdType
  | GhanaIdType
  | KenyaIdType
  | SouthAfricaIdType
  | IvoryCoastIdType;

/** Any ID-type key — curated literals stay in autocomplete, but server-defined
 *  keys (Global Documents) are accepted too. */
export type AnyIdType = IdType | (string & {});

/** Maps a country code to the ID types available in that country. Unknown
 *  (non-curated) countries fall back to `string` — their ID types are defined
 *  server-side, not in the local catalogue. */
export type IdTypeForCountry<C extends AnyCountry> =
  C extends 'NG' ? NigeriaIdType :
  C extends 'GH' ? GhanaIdType :
  C extends 'KE' ? KenyaIdType :
  C extends 'ZA' ? SouthAfricaIdType :
  C extends 'CI' ? IvoryCoastIdType :
  string;

export interface IdTypeDefinition {
  key: AnyIdType;
  label: string;
  /**
   * What the user actually types when it differs from the ID's name — e.g.
   * Tax ID lookups are keyed off the person's NIN, so the input asks for a NIN.
   */
  inputLabel?: string;
  digits?: number;
  pattern?: RegExp;
  /** Whether this ID type requires the user to photograph/upload a physical document. */
  requiresDocumentCapture: boolean;
  /**
   * How many sides of the document need to be scanned.
   * Only present when requiresDocumentCapture is true.
   * 'front_only' — single scan (passports, data-page only)
   * 'front_and_back' — both sides required (cards with info split across sides)
   */
  scanSides?: 'front_only' | 'front_and_back';
}

export type IdTypesByCountry = {
  [K in SupportedCountry]: readonly IdTypeDefinition[];
};

// ---------------------------------------------------------------------------
// KYC flow steps
// ---------------------------------------------------------------------------

export type VerificationStep =
  | 'consent'
  // Contact-verification OTP steps — right after consent (cheap pre-filter
  // before document/liveness spend). Present when the workflow/props enable them.
  | 'email-verification'
  | 'phone-verification'
  | 'country-select'
  | 'id-type'
  | 'id-input'
  | 'document-capture'
  // eMRTD chip read — native (mobile) SDKs only; the web SDK never puts it in
  // the step order (Web NFC can't do ISO-DEP) but renders its screen for the
  // builder preview, where it stands in for the visually-identical mobile UI.
  | 'nfc'
  | 'business-details'
  // KYB application steps — present only when the workflow configures them.
  | 'business-key-people'
  | 'business-documents'
  | 'applicant-role'
  | 'liveness'
  | 'proof-of-address'
  // Artefacts the org holds ON FILE, not the identity evidence the
  // verification is decided on. The org names each one it asks for.
  | 'supporting-documents'
  // Address Intelligence, as real steps (progress bar advances through them).
  // 'address-collection' is the PIN step and keeps the original wire name for
  // session-progress and step-log compatibility; search/entrance/review exist
  // only on individual flows (KYB keeps the single premises step).
  // Picking a saved address from the person's Toden address book (offered
  // only when the organisation has address book reuse on).
  | 'address-book'
  | 'address-search'
  | 'address-collection'
  | 'address-entrance'
  | 'address-review'
  // The bank account the person (or business) names, checked against the
  // verified name (lib/bank-account.ts). After the address steps, before the
  // questionnaire.
  | 'bank-account'
  | 'questionnaire'
  | 'submitted';

/** How flow progress is drawn — see {@link VerificationConfig.progressStyle}. */
export type ProgressStyle = 'steps' | 'bar' | 'none';

// ---------------------------------------------------------------------------
// Proof of Address (utility bill / bank statement / tenancy document)
// ---------------------------------------------------------------------------

export type PoaDocumentType =
  | 'utility_bill'
  | 'bank_statement'
  | 'tenancy_agreement'
  | 'government_document'
  | 'other';

/**
 * Whether the applicant's name must appear on the proof-of-address document.
 * The SERVER judges this; the SDK only reads it to word the step honestly
 * (a rule of `off` asks for a document that shows the address, not the name).
 */
export type PoaNameRule = 'required' | 'optional' | 'off';

/** The documents inside each kind (lib/poa-subtypes.ts); add-only. */
export type PoaDocumentSubtype =
  | 'electricity_bill'
  | 'water_bill'
  | 'gas_bill'
  | 'internet_bill'
  | 'phone_bill'
  | 'waste_bill'
  | 'bank_statement'
  | 'credit_card_statement'
  | 'mortgage_statement'
  | 'loan_statement'
  | 'tenancy_agreement'
  | 'lease_agreement'
  | 'property_title'
  | 'tax_document'
  | 'property_rates_bill'
  | 'voter_registration'
  | 'voter_id'
  | 'benefits_letter'
  | 'government_letter'
  | 'insurance_document'
  | 'employer_letter'
  | 'education_letter'
  | 'other_document';

export interface ProofOfAddressConfig {
  /** Adds the Proof of Address step (after capture, before the questionnaire). */
  enabled?: boolean;
  /** Countries the org accepts addresses from — what the address scope's
   *  declared-country picker offers (absent/empty = every country). */
  countries?: string[];
  /** Accepted document kinds (absent = all). */
  documentTypes?: PoaDocumentType[];
  /** Per-country narrowing of the accepted kinds (ISO-2 key). A present entry
   *  REPLACES `documentTypes` for that country; absent = the global set. */
  countryDocuments?: Record<string, PoaDocumentType[]>;
  /** The documents accepted inside the kinds. A kind none of these belong to
   *  accepts all of its own (lib/poa-subtypes.ts); absent = all. */
  documentSubtypes?: PoaDocumentSubtype[];
  /** Days a recognised document stays valid, over its kind's window. The
   *  server applies it; the SDK states the kind's window. */
  documentSubtypeValidity?: Partial<Record<PoaDocumentSubtype, number>>;
  /** Custom label shown for the 'other' document kind (absent = "Other document"). */
  otherLabel?: string;
  /** Recency window the server checks the document date against (default 90). */
  maxAgeDays?: number;
  /** How the applicant provides the document (absent = both). */
  capture?: 'both' | 'camera' | 'file';
  /** Per-kind recency window in days, over `maxAgeDays` (0 = no limit). */
  documentValidity?: Partial<Record<PoaDocumentType, number>>;
  /** The default name rule for every country and kind (absent = required). */
  nameMatch?: PoaNameRule;
  /** Per-country, per-kind exceptions to `nameMatch` (ISO-2 → kind → rule). */
  countryNameMatch?: Record<string, Partial<Record<PoaDocumentType, PoaNameRule>>>;
}

// ---------------------------------------------------------------------------
// Address Intelligence (smart-address capture + corroboration)
// ---------------------------------------------------------------------------

/**
 * One requested supporting document. There is no catalogue: the organisation
 * names its own, so the SDK renders the title and guidance the workflow sent.
 */
export interface SupportingDocumentRequest {
  /** The organisation's own slug — the wire `type` this upload submits as. */
  key: string;
  /** The title the applicant reads. A document without one is not asked for. */
  label?: string;
  /** Guidance under the slot: which document, and what it has to show. */
  description?: string;
  /**
   * Server-side only: what the document is corroborated against once it is
   * uploaded. The SDK never evaluates a document.
   */
  checks?: Array<'id_number' | 'name'>;
  /**
   * The named values the server will read off it. The SDK reads the NAMES
   * alone, to tell the applicant what the document is being taken for; the
   * reading itself is entirely server-side.
   */
  fields?: Array<{ key: string; label?: string }>;
  required?: boolean;
  /**
   * Which verified IDs this document is asked for, as `"CC/idType"` composites
   * (e.g. `["NG/nin"]`). Absent/empty = every ID the flow offers.
   */
  idTypes?: string[];
  /**
   * Offer it on every flow, whatever ID was verified, so `idTypes` decides only
   * who MUST provide it rather than who sees the slot. Absent = the scope hides
   * it from everybody else, which is the default.
   */
  alwaysAsk?: boolean;
  /**
   * How it is provided: a file (`upload`, the default), a signature drawn on
   * screen (`draw`), or either (`draw_or_upload`).
   */
  capture?: 'upload' | 'draw' | 'draw_or_upload' | 'camera' | 'file';
}

export interface SupportingDocumentsConfig {
  enabled?: boolean;
  types?: SupportingDocumentRequest[];
  /** Server-side only: how long the collected files are kept. */
  retentionDays?: number;
  /** Server-side only: the delivery allowlist for the per-document verdicts. */
  returnedData?: string[];
}

export interface AddressCollectionConfig {
  /** Adds the address-collection step (after Proof of Address, before the questionnaire). */
  enabled?: boolean;
  /** Block Continue without a confirmed pin (the server 422s without one too). */
  requirePin?: boolean;
  /** Whether the door-photo input is offered/required (default optional). */
  photo?: 'off' | 'optional' | 'required';
  /** Whether the directions field is offered/required (default optional). */
  directions?: 'off' | 'optional' | 'required';
  /**
   * The typed property fields — "Building or compound name" + "House or flat
   * number" (default 'optional': shown, skippable). 'required' (user decision
   * 2026-09-03) = the house/flat NUMBER must be given; the building name
   * stays optional within the pair.
   */
  propertyFields?: 'off' | 'optional' | 'required';
  /**
   * Per-field modes for the typed details-sheet fields (the KYB companyInfo
   * model). Absent field = the propertyFields group default. Server mirror:
   * kyc-core lib/workflows/address-fields.ts — keep in lockstep. For a
   * required field the applicant left untouched, the SDK submits the
   * DISPLAYED map prefill (they saw and confirmed it by continuing).
   */
  fields?: Partial<
    Record<
      | 'propertyName'
      | 'propertyNumber'
      | 'street'
      | 'unit'
      | 'neighbourhood'
      | 'city'
      | 'state'
      | 'postcode',
      'off' | 'optional' | 'required'
    >
  >;
  /**
   * Street View entrance framing (default 'optional' — ON wherever coverage
   * exists; 'off' opts out): the applicant pans a Google Street View panorama
   * to frame their entrance and the SERVER fetches the framed image —
   * provenance-honest, never mixed with the first-party photo, which stays the
   * fallback. 'required' (user decision 2026-09-03) removes the skip
   * affordance while coverage exists — a CLIENT-UX gate only, because
   * coverage is not guaranteed anywhere and no-coverage still falls back to
   * the photo. Renders on hosted pages (in-document key) and embedded mounts
   * (the framed /embed/street-view page).
   */
  streetView?: 'off' | 'optional' | 'required';
  /**
   * Take a one-shot device GPS fix when the pin is confirmed, so the server
   * can judge "captured at the claimed address" (the `attested` tier). The fix
   * is a CLAIM the server evaluates, never a verdict.
   */
  attestPresence?: boolean;
  /**
   * Presence verification (mobile SDKs report; the web SDK reads this only to
   * set expectations: the consent notice on the step and the success-screen
   * bullets saying the address will be confirmed over the coming days).
   */
  presence?: {
    enabled?: boolean;
    /**
     * The org opts into OS geofencing on the mobile SDKs. The web SDK runs no
     * background tier itself; the flag reaches it so the intro screen (also
     * the builder preview's stand-in for the mobile one) can say, once and up
     * front, that an "allow all the time" prompt is coming.
     */
    background?: boolean;
  };
}

// ---------------------------------------------------------------------------
// NFC Chip Verification (eMRTD chip read — mobile SDKs; web = preview stand-in)
// ---------------------------------------------------------------------------

export interface NfcConfig {
  /** Adds the chip-read step (native SDKs; the web SDK renders it for preview only). */
  enabled?: boolean;
  /** Which chip-capable IDs run the step, as "CC/idType" keys (absent = all). */
  idTypes?: string[];
  /**
   * Show a manual "skip" affordance so a user without an NFC-capable device
   * (or who can't complete the read) can proceed. Devices with no NFC radio
   * auto-skip regardless — this is the escape hatch on NFC-capable phones.
   */
  allowSkip?: boolean;
}

// ---------------------------------------------------------------------------
// Contact verification (email / phone OTP possession checks)
// ---------------------------------------------------------------------------

/** Which code field the SDK renders — the org picks this in the builder. */
export type OtpInputStyle = 'segmented' | 'text';

export interface EmailVerificationConfig {
  /** Adds the email OTP step (right after consent). */
  enabled?: boolean;
  /**
   * Work addresses only. The server refuses a free-provider address (Gmail,
   * Outlook and the like) at send with `invalid_destination`, reason
   * `corporate_email_required`; the SDK does not pre-check it.
   */
  corporateOnly?: boolean;
  /**
   * Whether a verified email is required to proceed (default true when
   * enabled). `false` shows a "skip for now" affordance and the server accepts
   * a submission without the proof.
   */
  required?: boolean;
  /** Number of digits in the code (4–8; default 6). Drives the OTP-input slots. */
  codeLength?: number;
  /** Wrong-code entries allowed per code before it's dead (1–5; default 3). */
  maxAttempts?: number;
  /** Code field style: 'segmented' boxes (default) or a plain 'text' input. */
  inputStyle?: OtpInputStyle;
  /**
   * Letters as well as digits in the code (default false: digits only). The
   * server sends from 23456789ABCDEFGHJKMNPQRSTUVWXYZ and compares without
   * regard to case; the field accepts any letter or digit and upper-cases it.
   */
  alphanumericCode?: boolean;
  /**
   * Decline the whole session when a code's attempts run out (default false:
   * the applicant can request a new code). Read by the server, which answers
   * `409 session_declined`; the SDK then shows the declined screen.
   */
  declineOnLastAttempt?: boolean;
}

export interface PhoneVerificationConfig {
  /** Adds the phone OTP step (right after consent / email verification). */
  enabled?: boolean;
  /** Required to proceed (default true when enabled); `false` adds a skip. */
  required?: boolean;
  /** Number of digits in the code (4–8; default 6). Drives the OTP-input slots. */
  codeLength?: number;
  /** Wrong-code entries allowed per code before it's dead (1–5; default 3). */
  maxAttempts?: number;
  /** Code field style: 'segmented' boxes (default) or a plain 'text' input. */
  inputStyle?: OtpInputStyle;
  /**
   * Letters as well as digits in the code (default false: digits only). The
   * server sends from 23456789ABCDEFGHJKMNPQRSTUVWXYZ and compares without
   * regard to case; the field accepts any letter or digit and upper-cases it.
   */
  alphanumericCode?: boolean;
  /**
   * Decline the whole session when a code's attempts run out (default false:
   * the applicant can request a new code). Read by the server, which answers
   * `409 session_declined`; the SDK then shows the declined screen.
   */
  declineOnLastAttempt?: boolean;
  /** Offered delivery channels (default ['sms']). With WhatsApp on offer and a served sender, the step starts on WhatsApp. */
  channels?: Array<'sms' | 'whatsapp'>;
  /** A country's own channels (ISO alpha-2 to channels), served by Core as the workflow saved them; they replace `channels` for numbers of that country. */
  countryChannels?: Record<string, Array<'sms' | 'whatsapp'>>;
  /**
   * Show the WhatsApp opt-in before a code is sent by WhatsApp. Set by the
   * workflow. The opt-in shows whenever WhatsApp is on offer; this setting
   * also offers it when Core picks the channel itself and lists SMS only.
   */
  consent?: { whatsappOptIn?: boolean };
  /**
   * Who sends WhatsApp codes, served by Core: `organisation` when the step
   * sends from the organisation's own WhatsApp account, which picks the
   * organisation's opt-in notice. `simulated` in Sandbox and Development,
   * where Core only pretends to send WhatsApp (the code is the sandbox code).
   * Anything but `organisation`: Toden's sender and notice.
   */
  whatsappSender?: 'toden' | 'organisation' | 'simulated';
  /** Default dial-code country for the phone input (falls back to the flow's country). */
  defaultCountry?: string;
  /** The dial-code countries the phone input offers (ISO-2; absent = all). One country is shown fixed, with no picker. */
  countries?: string[];
}

// ---------------------------------------------------------------------------
// Extra-info questionnaire (compliance declarations)
// ---------------------------------------------------------------------------

export interface QuestionnaireFieldOption {
  value: string;
  label: string;
  /**
   * Marks a choice that is not an answer on its own — an "Other". Selecting it
   * reveals a required free-text input, stored as the `<key>_other` companion
   * answer (the same shape as a money field's `<key>_currency`).
   */
  requiresDetail?: boolean;
  /** Label for the detail input (default "Please specify"). */
  detailLabel?: string;
  /** Placeholder for the detail input (default `Tell us more about "<label>"`). */
  detailPlaceholder?: string;
}

export interface QuestionnaireField {
  /** Stable snake_case key — also the webhook/decisioning field name. */
  key: string;
  label: string;
  /**
   * 'money' = amount + currency. The answer stores `<key>` (number, 2dp) and
   * a `<key>_currency` companion (ISO code).
   */
  type: 'text' | 'number' | 'money' | 'select' | 'multiselect' | 'boolean' | 'date';
  required?: boolean;
  placeholder?: string;
  helpText?: string;
  options?: QuestionnaireFieldOption[];
  min?: number;
  max?: number;
  /** money only: allowed ISO currency codes; the first is the default. */
  currencies?: string[];
}

export interface QuestionnaireConfig {
  /** Off switch for the step. Omitted/true = shown; false = skipped even though
   *  the questions remain configured (the builder's Questionnaire toggle). */
  enabled?: boolean;
  title?: string;
  description?: string;
  fields: QuestionnaireField[];
}

export type QuestionnaireAnswerValue = string | number | boolean | string[];

// ---------------------------------------------------------------------------
// Appearance / theming
// ---------------------------------------------------------------------------

export interface VerificationAppearance {
  /** Brand color — drives buttons, selected states, focus rings (`--primary`/`--ring`). */
  primaryColor?: string;
  /** Text/icon color rendered on top of `primaryColor` (e.g. button labels) (`--primary-foreground`). */
  primaryTextColor?: string;
  /** Accent color for subtle hover/active surfaces (`--accent`). */
  accentColor?: string;
  /** Modal background color (`--background`). */
  backgroundColor?: string;
  /** Elevated surface color for cards/panels (`--secondary` + `--muted`). */
  surfaceColor?: string;
  /** Border + input outline color (`--border` + `--input`). */
  borderColor?: string;
  /** The dimmed backdrop behind the modal (any CSS colour, alpha included). */
  overlayColor?: string;
  /** Primary text color (`--foreground`). */
  textColor?: string;
  companyName?: string;
  /**
   * Logo to show in the flow.
   * - An image URL renders that logo.
   * - The literal `'default'` renders the org's own logo from the server config
   *   response (falls back to the built-in shield if the org has none set).
   * - Omitted shows the organisation's logo, as `'default'` does (the built-in
   *   shield if the organisation has none).
   * - An empty string (`''`) shows no logo. A workflow's "None" logo is this,
   *   and it wins over a logo the app sets.
   */
  logo?: string;
  /**
   * Corner radius in px for buttons, inputs and cards — the whole radius ladder
   * scales proportionally from it, so `0` squares the SDK off and `20` softens
   * it. Clamped to 0–32. Circular elements (avatars, the camera oval, the
   * liveness ring) are never affected. Defaults to 12.
   */
  borderRadius?: number;
  /**
   * Body font-family, e.g. `"Inter"` or `"Inter, Helvetica"`.
   *
   * A Google Font name (e.g. `"Inter"`) is LOADED for you — the SDK injects the
   * stylesheet, so allow `fonts.googleapis.com` / `fonts.gstatic.com` if you run
   * a strict CSP. Any other family is applied but not fetched, which is what you
   * want for a font you already self-host. Either way it falls back through
   * `system-ui` if it can't resolve.
   */
  fontFamily?: string;
  /** Heading font-family. Falls back to {@link fontFamily} when only that is set. */
  headingFontFamily?: string;
  /**
   * Colour overrides applied only in DARK mode.
   *
   * The base colours above are the light palette. Without this block a branded
   * flow keeps its light background after the user toggles to dark — these
   * tokens are set as inline custom properties, which outrank the SDK's own
   * `.dark` rules. Only the colour keys are read; `theme`, `logo` and the
   * typography fields are ignored here.
   */
  dark?: Pick<
    VerificationAppearance,
    | 'primaryColor'
    | 'primaryTextColor'
    | 'accentColor'
    | 'backgroundColor'
    | 'surfaceColor'
    | 'borderColor'
    | 'overlayColor'
    | 'textColor'
  >;
  /** Initial mode. 'system' (the default when neither this nor the workflow
   *  sets one) follows the device's prefers-color-scheme, live; applied on
   *  mount; the theme toggle can flip it. */
  theme?: 'light' | 'dark' | 'system';
}

// ---------------------------------------------------------------------------
// Consent screen content
// ---------------------------------------------------------------------------

export interface VerificationConsentContent {
  /**
   * Heading on the consent (welcome) screen. Supports `{firstName}` /
   * `{lastName}` tokens (from `userData`) and, for KYB flows, `{businessName}`
   * (from `userData.businessName` — the business details aren't collected until
   * after consent). Absent values resolve to an empty string. Defaults to
   * `Welcome, {firstName}` when a first name is known, otherwise
   * `Identity Verification`.
   */
  title?: string;
  /**
   * Sub-text under the heading. Supports the same `{firstName}` / `{lastName}` /
   * `{businessName}` tokens. Defaults to the built-in regulatory copy.
   */
  description?: string;
}

// ---------------------------------------------------------------------------
// Success (submitted) screen content
// ---------------------------------------------------------------------------

export interface VerificationSuccessContent {
  /**
   * Heading on the success screen shown after a verification is submitted.
   * Supports `{firstName}` / `{lastName}` tokens (from `userData`) and, for KYB
   * flows, `{businessName}` (the registration name the applicant entered, or
   * `userData.businessName`). Absent values resolve to an empty string. Defaults
   * to `Verification Submitted!`.
   */
  title?: string;
  /**
   * Sub-text under the heading. Supports the same `{firstName}` / `{lastName}` /
   * `{businessName}` tokens. Defaults to the built-in "submitted for review" copy.
   */
  description?: string;
  /**
   * Where the HOSTED flow sends the user after submission. On a hosted link
   * there is no host page to close back to, so the terminal button becomes
   * "Continue" and navigates here; without it the hosted flow ends on a
   * "you can close this tab" line. Must be an http(s) URL (validated at
   * publish). Ignored on embedded SDK mounts — they keep Done → `onClose`.
   */
  redirectUrl?: string;
  /**
   * Label for the redirect button (default `Continue`). Only applies when
   * {@link redirectUrl} is set — with no redirect there is no button to label.
   * Keep it short: it renders as a button, so a long label wraps on a phone.
   */
  redirectLabel?: string;
}

// ---------------------------------------------------------------------------
// Voice guidance (spoken liveness instructions)
// ---------------------------------------------------------------------------

/**
 * Configuration for the spoken liveness instructions ("nod your head",
 * "blink", …). This is text-to-speech **output** played to the user for
 * accessibility — it never records audio, so no microphone permission is
 * involved.
 *
 * Structured as an object (rather than a bare boolean) so a `language` can be
 * added later without a breaking change — Myaza operates across NG/GH/KE/ZA/CI,
 * and French guidance for CI is a likely future need.
 */
export interface VoiceGuidanceConfig {
  /** Whether spoken guidance plays. Default `true` (on for accessibility). */
  enabled?: boolean;
  /**
   * BCP-47 language tag for the spoken voice (e.g. `'en-US'`, `'fr-FR'`).
   * Defaults to `'en-US'`. Selects the device voice, and the language of the
   * Toden voice clips by its primary subtag (`'en-US'` plays the `en` clips).
   * The spoken text mirrors the on-screen instruction.
   */
  language?: string;
  /**
   * Who speaks to everyone the applicant's country and its neighbours have no
   * Toden voice for: a Toden voice id (e.g. `'lyra'`), usually picked per
   * workflow in the builder, or `'device'` for the device's own voice for
   * everyone. Omitted: an American Toden voice is the last fallback.
   *
   * From 4.4.0 the prompts are spoken, in order, by a Toden voice from the
   * country of the document being verified, a neighbouring country's, this
   * voice, then an American one. The device's voice still speaks a prompt with
   * no clip (a reworded one, a language without clips, a clip that has not
   * loaded). Before 4.4.0 an omitted voice meant the device's voice.
   */
  voice?: string;
  /**
   * How the voice is matched to the applicant's country: `'any'` (the
   * default), `'female'` or `'male'` of that country's Toden voices, or
   * `'off'` to skip their country and its neighbours. The country is the one
   * the document being verified is from (picked in the flow, or the `country`
   * you passed). Where the country has no voice of the gender asked for, one of
   * its other voices speaks. One voice is chosen per person and kept for the
   * session.
   */
  localVoice?: 'female' | 'male' | 'any' | 'off';
  /**
   * Whether a person whose country Toden has no voice from hears a
   * neighbouring country's voice (a Tanzanian a Kenyan voice, say). Which
   * countries stand in for which is Toden's own short list. Default `true`.
   */
  localVoiceNeighbours?: boolean;
}

/**
 * `voiceGuidance` prop value. Accepts a bare boolean for ergonomics
 * (`voiceGuidance={false}`) or the full {@link VoiceGuidanceConfig} object.
 */
export type VoiceGuidanceOption = boolean | VoiceGuidanceConfig;

// ---------------------------------------------------------------------------
// Client-side SDK config  (<Verification /> props & useVerification options)
// ---------------------------------------------------------------------------

export interface VerificationConfig<C extends AnyCountry = AnyCountry> {
  /**
   * Bearer token sent as the Authorization header. The key prefix is the single
   * source of truth for the environment — the SDK derives it (and the base URL)
   * automatically: `pk_dev_…` → development, `pk_test_…` → sandbox,
   * `pk_live_…` → production. An unrecognized prefix throws.
   */
  apiKey: string;

  /**
   * Dev-only base-URL override. Only applied for **development** keys
   * (`pk_dev_…`); defaults to `http://localhost:3001`. Ignored for sandbox /
   * production keys.
   */
  devUrl?: string;

  /**
   * Run the SDK from a **published Workflow** built in the Myaza
   * dashboard (`wf_…`). The SDK fetches the workflow’s configuration from the
   * server and uses it as the source of truth: **workflow config wins over any
   * overlapping props** (country, idTypes, step toggles, appearance, copy).
   * Runtime data — `userId`, `userData`, `metadata`, callbacks — always comes
   * from your code. With a `workflowId`, `country` becomes optional.
   *
   * An unknown/unpublished flow surfaces as a blocking `invalid_workflow` error
   * (via {@link onError} and the modal), never a silently different flow.
   */
  workflowId?: string;

  /**
   * Two-letter (ISO-2) country code. Required unless {@link workflowId} is set
   * (the flow carries the country) or {@link subjectType} is `'business'` (the
   * business block carries its own registry country). ANY ISO country works —
   * non-curated countries render their ID types from the server's metadata
   * (Global Documents); the org's grants are enforced server-side.
   *
   * With a workflow, the workflow's countries win. On a workflow that offers
   * ONE country this prop changes nothing. On a workflow that offers SEVERAL,
   * pass the country your app already knows this person is from: when the
   * workflow offers it, the country picker opens on it, ahead of the
   * workflow's own country and the visitor's location, and
   * {@link lockCountry} removes the picker altogether. A country the workflow
   * does not offer is ignored.
   */
  country?: C;

  /**
   * What the flow verifies: an individual (KYC, the default) or a business
   * (KYB registry lookup). Normally supplied by a resolved workflow. Without a
   * workflow, `'business'` with {@link business} runs KYB from these props: the
   * session is started as a business one, and the organisation needs KYB
   * without a workflow switched on by Toden (otherwise the start is refused
   * with `business_verifications_disabled`).
   */
  subjectType?: import('./business').SubjectType;

  /**
   * Workflow SCOPE — what this flow verifies about the subject (absent = the
   * full verification): 'address' (the smart-address capture is the whole
   * flow), 'biometric-authentication' / 'biometric-enrollment' (a liveness
   * selfie against / into the biometric template), 'questionnaire'
   * (declarations only) or 'contact' (email/phone possession checks only).
   * Normally rides a resolved workflow config; the server requires a
   * published workflow of the matching scope for the submission.
   */
  scope?: import('../lib/scope').WorkflowScope;

  /**
   * Business (KYB) subject configuration — the registry country, offered
   * products, and whether the registered business name is required. Like
   * {@link subjectType}, this normally rides a resolved workflow config; without
   * a workflow it is what a business session runs from.
   */
  business?: import('./business').WorkflowBusinessConfig;

  /**
   * With {@link country}, on a flow that offers several countries: fix the
   * flow to that country, with no country picker at all. Ignored when no
   * `country` is passed, or when the flow does not offer it (the picker then
   * shows as usual).
   */
  lockCountry?: boolean;

  /**
   * @internal Set by the SDK, never by your code: the offered country your
   * `country` prop named on a multi-country flow, so the country step can mark
   * it and list it first (lib/app-country.ts).
   */
  appCountry?: AnyCountry;

  /**
   * Multi-region configuration. When more than one country is listed the flow
   * opens with a country-select step; the picked country's `idTypes` override
   * the root {@link idTypes} list. `country` acts as the default/primary.
   * Typically supplied by a dashboard-built Workflow rather than hand-written.
   */
  countries?: Array<{
    country: AnyCountry;
    idTypes?: AnyIdType[];
    /** Multi-ID: which of this country's IDs each verification may offer. */
    multiIdSlots?: Array<{ idTypes?: string[] }>;
    /** Multi-ID in this country: false runs a single-ID verification here;
     *  absent or true follows {@link multiId}. */
    multiId?: boolean;
  }>;

  /** Subset of ID types to offer. Only types valid for the given country are accepted. */
  idTypes?: IdTypeForCountry<C>[];

  /**
   * On a multi-country flow, where the country is picked: a dropdown on the
   * ID-type step (`combined`, the default) or a country step of its own
   * (`separate`). See lib/id-selection-layout.ts.
   */
  idSelectionLayout?: import('../lib/id-selection-layout').IdSelectionLayout;

  /**
   * Multi-ID verification: the applicant verifies `count` IDs in one run, with
   * one selfie shared across all of them and ONE submission the server judges
   * by the pass policy (`minPassed` of `count`). This is the POLICY; WHICH IDs
   * each verification offers is per country (`countries[].multiIdSlots`), so
   * multi-region flows work — the applicant picks their country first, then
   * walks that country's slots. Normally supplied by a workflow.
   */
  multiId?: { count: number; minPassed: number };

  /**
   * The org's own reference for the person being verified (e.g. your internal
   * user id). It is **not** matched during verification — it becomes
   * `Entity.externalUserId` at the KYC seam, so repeat checks of the same user
   * collapse onto one entity and you can correlate results back to your record.
   * Optional; when omitted the server falls back to the provider record id.
   */
  userId?: string;

  /** Pre-populated user data. Fields provided here won't be collected again. */
  userData?: {
    firstName?: string;
    lastName?: string;
    dateOfBirth?: string;
    /**
     * The name of the business being verified (KYB flows). Only used to fill the
     * `{businessName}` token in consent/success copy when known upfront — it is
     * NOT collected from the user (the registry lookup is the source of truth).
     */
    businessName?: string;
    /**
     * The applicant's email, when you already hold it. The email verification
     * step opens filled in with it (the person can change it), and it is
     * submitted so your organisation can have the applicant emailed about a
     * decision, for example once their verification is approved.
     */
    email?: string;
    /**
     * The applicant's phone number in international format (a plus, the country
     * code, then the number, e.g. +2348012345678). The phone verification step
     * opens filled in with it, and the person can change it.
     */
    phone?: string;
  };

  /**
   * What is already known about the COMPANY (KYB flows).
   *
   * The business counterpart to `userData`: it seeds the details step so an
   * applicant minted a link for a named company does not retype what the org
   * already holds. PREFILL, never assertion, so every value stays editable and
   * the registry lookup remains the source of truth.
   */
  businessPrefill?: {
    /** The register the company is on, so the applicant does not pick it. */
    country?: string;
    registrationNumber?: string;
    registrationName?: string;
  };

  /** Enable the live-selfie capture step */
  enableSelfie?: boolean;

  /** Enable the document-photo capture step */
  enableDocumentCapture?: boolean;

  /**
   * Allow picking a document photo from the device (gallery / file picker /
   * drag-and-drop) as an alternative to the live camera capture. Default `true`.
   * When `false`, all "upload a photo instead" affordances are hidden and the
   * user must capture with the camera.
   */
  allowDocumentUpload?: boolean;

  /**
   * Allow scanning the document live with the camera (viewfinder with
   * auto-capture). Default `true`. When `false`, document capture is upload
   * only: the step never opens the camera and the user uploads a photo of each
   * side instead. At least one of `allowDocumentScan` and `allowDocumentUpload`
   * must stay on; if both are `false`, the camera stays on.
   */
  allowDocumentScan?: boolean;

  /**
   * Show the review screen, with Retake and Continue, after a document scan.
   * Default `true`. When `false`, a scan moves straight on. Uploaded photos
   * always get it, and so does a scan with a problem to fix.
   */
  documentReview?: boolean;

  /**
   * Record sound on the document capture video. Default `false`. If the microphone is refused or unavailable the clip
   * records without sound and the flow continues. In an iframe, allow it with
   * `allow="camera; microphone"`.
   */
  documentAudio?: boolean;

  /**
   * Record sound on the liveness recording, on the same terms as
   * `documentAudio`. Default `false`.
   */
  livenessAudio?: boolean;

  /** Enable liveness detection during selfie capture (default: true) */
  enableLiveness?: boolean;

  /**
   * Spoken liveness instructions (accessibility). `true`/omitted = on,
   * `false` = off, or a {@link VoiceGuidanceConfig} for finer control
   * (e.g. `{ enabled: true, language: 'fr-FR' }` or `{ voice: 'lyra' }`).
   * TTS output only — no microphone is used. Default: on. Overrides the
   * workflow's setting key by key: `{ voice: 'rory' }` keeps the workflow's
   * `enabled` and `language`, and a bare boolean sets `enabled` only.
   */
  voiceGuidance?: VoiceGuidanceOption;

  /**
   * How Presence Intelligence verifies liveness when the selfie step runs:
   * `'gestures'` (default) — randomized gesture challenges; `'flash'` — the
   * screen emits a random color sequence and the face's reflection is verified
   * (fast, hold-still, defeats replays/injection); `'both'` — gestures then
   * flash (strongest). Usually configured in the workflow builder.
   */
  livenessMode?: 'gestures' | 'flash' | 'both' | 'passive';
  /** Flash-liveness sequence length (colours) for `flash`/`both`. 2–5, default 4. */
  flashSequenceLength?: number;
  /**
   * Maximum liveness attempts, 1 to 3, or `false` for no limit; absent means
   * 3, the default. Each failed
   * check is reported to the server, the failure panel says how many attempts
   * are left, and at the limit the server declines the session: the flow ends
   * on the declined screen and `onError` fires once with `session_declined`
   * (reason `liveness_attempts_exceeded`). The server reads the limit from the
   * published workflow, so it only applies to a workflow session. Usually
   * configured in the workflow builder.
   */
  maxLivenessAttempts?: number | false;
  /**
   * Bright screen during the selfie: while the liveness camera is on, the flow
   * switches to its LIGHT palette so the display lights the person's face, then
   * restores the previous theme when the step ends. On by default; only `false`
   * turns it off. Usually configured in the workflow builder.
   */
  livenessBrightScreen?: boolean;
  /**
   * Gesture guide: on the liveness camera, a face icon pops up in the window,
   * acts out the gesture being asked for once, then goes, coming back only if
   * the person stops responding. The instruction is shown in words either
   * way. On by default; only `false` turns it off. Usually configured in the
   * workflow builder.
   */
  livenessGestureGuide?: boolean;
  /**
   * Which gestures the liveness camera asks for (3D Active Motion and Dual
   * Check). `directions`: head turns and looks up or down, as many as
   * `livenessDirectionCount` (3 unless set), always with a turn, in an order
   * picked for the session. `classic`: two or three of nod,
   * turn, blink and smile. Unset is `classic`. Usually configured in the
   * workflow builder, where new workflows start on `directions`.
   */
  livenessGestureSet?: 'directions' | 'classic';
  /**
   * How many head directions the liveness camera asks for with
   * `livenessGestureSet: 'directions'`: 2, 3 or 4. Unset is 3. Every run
   * includes at least one head turn, left or right; the rest are picked at
   * random, in a random order. Usually configured in the workflow builder.
   */
  livenessDirectionCount?: number;
  /** Show the captured selfie, with Retake and Continue, before moving on.
   *  Off unless `true`; the liveness capture otherwise hands straight over. */
  selfieReview?: boolean;

  /**
   * Device Intelligence — device + IP fraud analysis (multi-accounting,
   * emulator, datacenter-IP, velocity). On by default and billed per
   * verification; `false` disables the analysis, its charge, and the SDK's
   * fingerprint collection. Normally set by the workflow builder.
   */
  deviceIntelligence?: boolean;

  /** Show a light/dark mode toggle button inside the modal header. Default `true`. */
  showThemeToggle?: boolean;

  /**
   * How progress through the flow is drawn in the header.
   *
   *   • `'steps'` — numbered circles, one per step, connected. Shows
   *     WHICH step you are on and how many there are, and collapses to a window
   *     when they no longer fit.
   *   • `'bar'` (default) — a single thin bar pinned to the bottom edge of the header.
   *     Quieter, and unaffected by step count, so it suits long flows and hosts
   *     who would rather the chrome said less.
   *   • `'none'` — no progress in the header at all. For hosts whose own
   *     surface already communicates progress, or short flows where a step
   *     count is more noise than reassurance. The brand row and controls stay;
   *     only the progress element is dropped.
   *
   * `'steps'` and `'bar'` convey the same fraction; the choice is how much room
   * it takes. `'none'` opts out of conveying it here.
   * Usually configured in the workflow builder.
   */
  progressStyle?: ProgressStyle;

  /**
   * Force the flow to render full screen on EVERY device. Desktop drops the
   * centered modal for the fullscreen layout and the expand/collapse button
   * is hidden (mobile is always fullscreen). Default `false`.
   */
  fullScreen?: boolean;

  /**
   * Offer "continue on your phone" device handoff. On **desktop**, before the
   * flow starts, the SDK shows a screen with a QR code + copyable link/code so
   * the user can finish on their phone (useful when the desktop has no webcam),
   * plus a "Continue on this device" CTA. When the phone submits, the desktop
   * auto-advances and fires {@link onSubmit}. Mobile devices skip the screen and
   * start the flow directly. Default `true`; set `false` to disable entirely.
   */
  deviceHandoff?: boolean;

  /**
   * Show the consent (welcome) screen as the flow's first step. Default
   * `true`. Set `false` when your own app has already collected the person's
   * consent, so the flow opens straight on its first real step (the contact
   * codes, the country picker, the ID list, the business form, or a scoped
   * flow's own check). Normally set by a workflow. Switching the screen off
   * does not change what you attest to the verification provider: consent
   * remains your organisation's statement.
   */
  consentStep?: boolean;

  /**
   * Silent capture: up to three unposed photos of the person, taken during
   * document capture only, when the document camera faces them (a laptop
   * webcam; a phone's rear camera sees only the document, so a phone browser
   * takes none). No extra permission prompt, nothing on screen, no delay. A
   * reviewer sees who was holding the ID. Default `true`; set `false` to
   * switch it off. Normally set by a workflow.
   */
  silentCapture?: boolean;

  /**
   * The biometric scopes' flow options (workflow-driven, or passed here on a
   * prop-configured mount): `selfieReview` shows the captured selfie with
   * Retake and Continue before submitting (off by default on both biometric
   * scopes); `resultDelivery` says where a re-authentication's verdict lands,
   * 'both' (the default: the SDK holds the person on one loading screen until
   * the check settles, and the org's webhook receives it too), 'app' (the
   * same wait, but the server sends no webhook for the check) or 'webhook'
   * (fire-and-forget); `doneButton` (default true) hides the final screen's
   * Done when the host app closes the flow itself from `onResult`. A flow key
   * wins per field. See lib/biometric-options.ts.
   */
  biometric?: import('../lib/biometric-options').BiometricFlowConfig;

  /**
   * Mobile-only: refuse to run the flow on a desktop/laptop. The SDK starts
   * only when it can CONFIRM a real handheld device — the check reads hardware
   * signals (GPU renderer, motion sensor, touch), never viewport width, so a
   * desktop browser in responsive/device-emulation mode is rejected too.
   *
   * Desktop visitors get the "continue on your phone" QR screen with the
   * "Continue on this device" option removed (or, when
   * {@link deviceHandoff} is `false`, a plain "use a mobile device" notice).
   * The server independently re-checks the submission and rejects a provable
   * desktop with `mobile_device_required`. Default `false`.
   */
  requireMobileDevice?: boolean;

  /**
   * Hide the close (X) button and block all user-initiated dismissal of the
   * modal — backdrop tap, Escape key, and (on mobile) swipe-down. When `true`,
   * the flow can only be closed programmatically via the `close()` returned by
   * {@link useVerification}. Default `false`. The terminal "Submitted" step is
   * already non-dismissible regardless of this flag.
   */
  disableClose?: boolean;

  /**
   * Open the verification modal immediately on mount instead of waiting for
   * the trigger button click (the button is not rendered). Used by embedded
   * preview surfaces (e.g. the dashboard flow builder); pairs naturally with
   * `deviceHandoff={false}`. Default `false`.
   */
  defaultOpen?: boolean;

  /**
   * Preview/mock mode (dashboard workflow builder). All WRITES are stubbed in
   * the browser: document photos, selfies, and liveness videos are never
   * uploaded and no verification is ever created — walking the flow is free of
   * side effects. Read-only calls (config, workflow resolution) still hit the
   * server so the preview reflects real grants + branding. Default `false`.
   */
  previewMode?: boolean;

  /**
   * The builder's DRAFT footer attribution, so the preview shows an unpublished
   * "Protected by" logo. Ignored unless `previewMode` is on: a real verification
   * always renders the attribution the server resolved from the published
   * workflow.
   */
  previewTrustAttribution?: SdkTrustAttribution;

  /**
   * Imperatively show a specific step (dashboard workflow builder: clicking a
   * step in the rail jumps the preview there). Prerequisite state (an ID type
   * of the right kind) is seeded automatically so mid-flow steps render.
   * Ignored when unset.
   */
  previewStep?: VerificationStep | null;

  /** Visual customisation */
  appearance?: VerificationAppearance;

  /** Override the consent (welcome) screen copy. */
  consent?: VerificationConsentContent;

  /** Override the success (submitted) screen copy. */
  success?: VerificationSuccessContent;

  /**
   * Custom copy for any text the SDK shows, by language then key, e.g.
   * `{ en: { 'common.continue': 'Next' } }`. Keys come from the text catalogue
   * (exported as TEXT_GROUPS). Unset texts keep the SDK default.
   */
  texts?: WorkflowTexts;

  /** The language texts are shown in (BCP-47, e.g. `en`, `fr`). Default `en`. */
  language?: string;

  /**
   * Lets the person change the language from the flow's header. A workflow may
   * set it; this prop wins over the workflow's. Default off.
   */
  languageSelector?: boolean;

  /**
   * Extra-info questionnaire shown after capture, right before submission —
   * compliance declarations like income, source of funds, expected volume.
   * Usually configured in the dashboard workflow builder (rides `workflowId`);
   * answers are validated server-side against the published definition and
   * delivered in `data.questionnaire` on verification webhooks.
   */
  questionnaire?: QuestionnaireConfig;

  /** The bank account step (lib/bank-account.ts). Set by the workflow. */
  bankAccount?: import('../lib/bank-account').WorkflowBankAccountConfig;

  /**
   * A reviewer sent this attempt back to redo specific steps.
   *
   * Never set by a consumer and never part of a published workflow — it is
   * stamped onto ONE session's config snapshot when somebody clicks "Send back",
   * so it arrives through the hosted bootstrap like any other session config.
   * Absent means the ordinary full flow.
   */
  resubmit?: ResubmitConfig;

  /**
   * Email Verification: an in-flow OTP possession check right after consent.
   * The user enters their email, receives a code, and types it in; the
   * verified contact + signals (disposable domain, free provider) are
   * delivered in `data.emailVerification` on verification webhooks and are
   * branchable in workflow decisioning (`email.*`). Usually configured in the
   * workflow builder (rides `workflowId`).
   */
  emailVerification?: EmailVerificationConfig;

  /**
   * Phone Verification: an in-flow OTP possession check (SMS/WhatsApp) right
   * after consent. Delivered in `data.phoneVerification` on webhooks and
   * branchable in decisioning (`phone.*`). Usually configured in the workflow
   * builder (rides `workflowId`).
   */
  phoneVerification?: PhoneVerificationConfig;

  /**
   * Proof of Address: collect a PoA document (utility bill, bank statement,
   * tenancy) after capture. The server reads it (Document AI), checks the name
   * against the verified subject + a recency window, and delivers the result
   * in `data.proofOfAddress` on verification webhooks — it never changes the
   * verification's own status. Usually configured in the workflow builder.
   */
  proofOfAddress?: ProofOfAddressConfig;

  /**
   * Address Intelligence: collect the user's smart address (a map pin,
   * optional door photo and directions). The server corroborates the pin
   * against the government record, the PoA document and the submission IP and
   * delivers the result in `data.addressIntel` on verification webhooks — it
   * never changes the verification's own status. Usually configured in the
   * workflow builder (rides `workflowId`).
   */
  /**
   * Supporting documents: artefacts the org must hold ON FILE, which are NOT
   * the identity evidence the verification is decided on. The person is
   * verified against the government database, and a downstream process still
   * wants a copy of the document itself on record. The org names each one.
   *
   * Each document is checked against the identity already verified and the
   * result rides `data.supportingDocuments` on verification webhooks; it never
   * changes the verification's own status. Which documents are asked for
   * depends on the ID the person verified with. Usually configured in the
   * workflow builder (rides `workflowId`).
   */
  supportingDocuments?: SupportingDocumentsConfig;

  addressCollection?: AddressCollectionConfig;

  /**
   * NFC Chip Verification: read the ID's eMRTD chip (e-passports & chip eIDs)
   * and run passive authentication server-side. Native (mobile) SDKs implement
   * the real chip read; the web SDK renders the screen only for the builder
   * preview (browsers can't do ISO-DEP). Usually configured in the workflow
   * builder (rides `workflowId`).
   */
  nfc?: NfcConfig;

  /**
   * Base path (or absolute URL) of your own copy of the liveness step's face
   * tracking files. When set, they are tried at `<assetsBasePath>/face-mesh/`
   * first, before the Toden server and the public CDN
   * (liveness/face-mesh-sources.ts). Unset by default.
   *
   * It no longer serves gesture pictures: a liveness gesture is asked for in
   * words and nothing demonstrates it.
   */
  assetsBasePath?: string;

  /**
   * Shadow-DOM style isolation (default `true`). The SDK renders inside its
   * own shadow roots carrying its own stylesheet, so your app's CSS cannot
   * restyle the SDK and the SDK's styles cannot leak into your app — no
   * global `styles.css` import needed. Set `false` to mount in the light DOM
   * instead (the pre-2.x behaviour), which requires importing
   * `@toden/react/styles.css` globally yourself.
   */
  styleIsolation?: boolean;

  /**
   * Arbitrary, free-form metadata forwarded verbatim with every verification
   * request. Nothing here is required or interpreted by the SDK/server — use
   * {@link userId} for the user reference, not a `userId` key in here.
   */
  metadata?: Record<string, string>;

  // Callbacks
  onStart?: () => void;
  onStepChange?: (step: VerificationStep) => void;
  /**
   * Fires immediately after the user submits their verification.
   * The submission is always status: 'processing' — results arrive async via webhook.
   */
  onSubmit?: (submission: VerificationSubmission) => void;
  /**
   * Fires once with the verdict when the flow WAITS for it in-app (a
   * biometric re-authentication on `resultDelivery: 'both'`, the default, or
   * 'app'). Never fires on a fire-and-forget flow, and never on a wait that
   * timed out: the webhook stays the record either way. Carries state and
   * reason only, never result data.
   */
  onResult?: (result: VerificationResult) => void;
  onClose?: () => void;
  /**
   * Fires for technical errors only. Receives a {@link VerificationError} — a real
   * `Error` that also carries a typed `code` (e.g. `camera_permission_denied`,
   * `upload_failed`, `network_error`). Verification *outcomes* never come
   * through here — they arrive via webhook / status polling.
   */
  onError?: (error: VerificationError) => void;
}

// ---------------------------------------------------------------------------
// <Verification /> component props
// ---------------------------------------------------------------------------

/**
 * Props for the `<Verification />` component: the full SDK config plus standard
 * `<button>` attributes for the built-in trigger button.
 *
 * The trigger renders a real `<button>`, so you can:
 * - pass `children` to set the button label/content (defaults to
 *   `Verify with {companyName}` / `Verify Identity`),
 * - pass `className` to restyle it (merged via `tailwind-merge`, so your
 *   classes override the defaults),
 * - forward any other button attribute (`disabled`, `aria-*`, `type`, …).
 *
 * `onClick` is owned by the SDK (it opens the modal) and is therefore omitted.
 * To build your own trigger element instead, use the `useVerification()` hook and
 * wire its `open()` to whatever you render.
 */
export type VerificationProps<C extends AnyCountry = AnyCountry> =
  VerificationConfig<C> &
    Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof VerificationConfig<C> | 'onClick'>;

// ---------------------------------------------------------------------------
// Hook return type
// ---------------------------------------------------------------------------

export interface UseVerificationReturn {
  open: () => void;
  close: () => void;
  isOpen: boolean;
  currentStep: VerificationStep | null;
}
