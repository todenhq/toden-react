import { uploadFileMetadata, type FileMetadataValues } from '../lib/file-metadata';
import type { SavedAddress } from '../lib/address-book';
import { sampleImageOnApi } from '../lib/sample-documents';
import { sandboxTestIdsFrom, type SandboxTestId } from '../lib/test-ids';
import { testContactsFrom, type TestContact, type TestContactChannel } from '../lib/test-contacts';
import { SDK_VERSION } from '../utils/device-metadata';
import { DEVICE_ID_HEADER, uploadDeviceIdHeader } from '../lib/upload-device-id';
import { persistentDeviceId } from '../lib/fingerprint';
import { recordNetworkFailure } from '../lib/journey';
import { appendUploadSession, uploadSessionField } from '../lib/upload-session';
import { uploadCamera } from '../lib/capture-cameras';
import { browserOffline, UPLOAD_TIMEOUT_MS, UploadOfflineError, UploadTimeoutError } from '../lib/upload-error';
import { compactDrawing, type SignatureDrawing } from '../lib/signature';
import { businessSearchQuery, type BusinessSearchParams } from '../lib/business-search';
import { livenessFailedResult, type LivenessFailedResult } from '../lib/liveness-attempts';
import type { BiometricConsentAgreeRequest, BiometricConsentCheckRequest } from '../lib/biometric-consent';
import { createContactEngineApi } from './contact-engine-api';
import { parseDirectionPlan, type DirectionPlan, type PlanRequest } from '../liveness/direction-plan';

export class VerificationApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public code?: string,
    public body?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'KYCApiError'; // the earlier name, kept: callers may match on it;
  }
}

function baseHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    'X-SDK-Version': SDK_VERSION,
  };
}

async function handleResponse<T>(res: Response): Promise<T> {
  // Some endpoints (e.g. upload confirm) return an empty body. Read as text
  // first so JSON.parse isn't called on "" — that would throw.
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }
  if (!res.ok) {
    const errObj = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
    const message = String(errObj.message ?? errObj.error ?? `Request failed with status ${res.status}`);
    const code = typeof errObj.error === 'string' ? errObj.error : undefined;
    throw new VerificationApiError(message, res.status, code, errObj);
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Media kinds the SDK can upload. Document/selfie photos plus best-effort videos. */
export type MediaUploadType =
  // Artefacts held on file — not the identity evidence the verification is
  // decided on. Images + PDF, like the other document types.
  | 'supporting_document'
  | 'document_front'
  | 'document_back'
  | 'selfie'
  | 'document_front_video'
  | 'document_back_video'
  | 'liveness_video'
  | 'proof_of_address'
  | 'business_document'
  | 'address_photo'
  // Silent capture: an unposed JPEG of the applicant from the front camera
  // (lib/silent-capture.ts). Image only.
  | 'silent_capture';

/**
 * How a document's bytes came to be, sent with the upload as `capture`:
 * `camera` for a photo the SDK's own live camera took (cropped or re-encoded
 * after, still a camera photo), `upload` for a file the person picked. Only
 * documents carry it; a selfie, recording or signature never does.
 */
export type UploadCapture = 'camera' | 'upload';

/** Extra fields an upload can carry. */
export interface UploadOptions {
  capture?: UploadCapture;
  /**
   * The readable name of the camera that took this capture, sent as `camera`.
   * Absent, the camera last opened for this kind of capture is named
   * (lib/capture-cameras.ts); never sent for a file, a sample or a signature.
   */
  camera?: string;
  /**
   * Sandbox only: the server's sample document picked in place of a capture
   * (lib/sample-documents.ts). The file is then never sent: the server stores
   * its own copy of the sample and answers its mediaId.
   */
  sampleId?: string;
  /**
   * The original file's own details, read before it was compressed
   * (lib/file-metadata), sent as `fileMetadata`. Absent, a live capture sends
   * its camera's and a picked file is read as it is sent; null sends none.
   */
  fileMetadata?: FileMetadataValues | null;
}

/** One of the server's Sandbox sample documents (`GET /api/v1/sample-documents`). */
export interface SampleDocument {
  id: string;
  kind: 'id_front' | 'id_back' | 'passport' | 'proof_of_address' | 'supporting_document' | 'business_document';
  label: string;
  mediaTypes: MediaUploadType[];
  /**
   * The specific documents it is, by the keys an input asks with (a proof of
   * address kind, a supporting document's key, a company document type).
   * Absent from an older server,
   * which then offers no sample for an input that names its document.
   */
  documents?: string[];
  /** On an ID card front: the id of the same card's back. Absent from an older server. */
  backId?: string;
  imageUrl: string;
  width: number;
  height: number;
}

/** Response from `POST /api/v1/upload` — the stored mediaId. */
export interface UploadResponse {
  mediaId: string;
}

/** Body of `POST /api/v1/document-capture/check`: one uploaded document side. */
export interface DocumentCaptureCheckRequest {
  mediaId: string;
  side: 'front' | 'back';
  country: string;
  idType: string;
  workflowId?: string;
  sessionId?: string;
  /**
   * The back's check only: the mediaId the front was uploaded as, so the server
   * reads both sides of the document together (2026-12-01).
   */
  frontMediaId?: string;
}

/** Body of `POST /api/v1/selfie-capture/check`: the selfie just uploaded. */
export interface SelfieCaptureCheckRequest {
  mediaId: string;
  sessionId?: string;
}

/** Whether the face comparison can read the selfie: `false` asks for a retake, `null` was not checked. */
export interface SelfieCaptureCheckResponse {
  face: boolean | null;
  usable: boolean | null;
  problem: 'no_face' | 'blurry' | 'dark' | 'small' | null;
  /** Whether the selfie shows colour. Absent from servers before 2026-12-09. */
  colour?: boolean | null;
  /** Why (add-only): the four problems or `no_colour`, which wins. Absent from servers before 2026-12-09. */
  reason?: string | null;
}

/** `true` fine, `false` looked and found nothing, `null` not checked. */
export interface DocumentCaptureCheckResponse {
  side: 'front' | 'back';
  face: boolean | null;
  barcode: boolean | null;
  /** The whole document is in the photo. Absent from servers before 2026-11-09. */
  complete?: boolean | null;
  /** Issued by the selected country. Absent from older servers. */
  country?: boolean | null;
  /** The country that issued it (ISO-2), only beside `country: false`. Absent before 2026-12-01. */
  issuingCountry?: string | null;
  /**
   * The chip's access key off the zone (number without fillers, dates YYMMDD),
   * only for a chip-capable ID with the chip step on. Absent before 2026-12-01.
   * The web SDK reads no chip, so it is parsed (`chipAccessOf`) but not kept.
   */
  chipAccess?: { documentNumber: string; dateOfBirth: string; dateOfExpiry: string };
  /**
   * The holder's nationality (ISO-2), sent only where the document names one
   * other than its own country, such as a residence card (servers from
   * 2026-12-08). The liveness voice speaks that accent. Personal data: never
   * logged or saved.
   */
  nationality?: string | null;
}

export interface VerifyRequest {
  country: string;
  /** Sandbox and Development only: the result a tester picked (lib/test-result.ts). Core ignores it in Production. */
  testOutcome?: import('../lib/test-result').TestOutcome;
  idType: string;
  idNumber?: string;
  /** Multi-ID: the committed slots, in pick order (2-3). idType/idNumber above
   *  mirror the first slot; the run's single selfie stays on mediaIds. */
  idChecks?: Array<{
    idType: string;
    idNumber?: string;
    documentFront?: string;
    documentBack?: string;
    /** Each check's OWN document recording — the row's flat
     *  documentFrontVideo column can hold only one of them. */
    documentFrontVideo?: string;
    documentBackVideo?: string;
  }>;
  /**
   * Business (KYB) submission block. Present ⇒ this is a business verification.
   * Runs from a published KYB workflow (`workflowId` or hosted link), or from
   * the business config the session was started with; there is no capture, so `mediaIds` is omitted. `idType` carries the product key for
   * transport symmetry.
   */
  business?: {
    registrationNumber: string;
    registrationName?: string;
    product?: string;
    /** The registry region (ISO 3166-2) chosen, where the register is split
     *  by state or region. Never sent with `regionNotListed`. */
    subdivisionCode?: string;
    /** "My state or region isn't listed": Core asks no register and treats the
     *  company as not found, so the workflow's not-found rule decides. Sent
     *  only when true. */
    regionNotListed?: boolean;
    /**
     * Contact email for key-people verification — the server emails this
     * address the invite links when the workflow's `keyPeople.invite.channel`
     * is 'email' and a role needs full KYC. Optional; sent only when non-empty.
     */
    contactEmail?: string;
    /** Company profile (collectCompanyInfo fields) — echoed on the org's
     *  webhook and address-matched against the registry. */
    address?: string;
    email?: string;
    phone?: string;
    website?: string;
    /** Uploaded supporting documents (only honored when the workflow's
     *  `business.documents` block configures them). */
    documents?: Array<{ type?: string; group?: string; mediaId: string }>;
    /** Applicant-declared directors & owners (≤20; `email` drives auto-sent
     *  invites; only honored when the workflow sets `keyPeople.collect`). */
    keyPeople?: Array<{
      name: string;
      role: import('../types/business').KeyPersonRole;
      email?: string;
      /** The person's ISO-2 country — drives their verification link's country. */
      country?: string;
      ownershipPct?: number;
      /** This entry IS the applicant (picked on the applicant-role step) —
       *  the server merges it with the applicant row: one person, one KYC,
       *  one screening, no invite. */
      isApplicant?: boolean;
    }>;
    /** The applicant's declared role (+ optional name — the server backfills
     *  it from their verified KYC when absent). */
    applicant?: { role: import('../types/business').ApplicantRole; name?: string };
  };
  /**
   * Attribution: the published flow ("flow_…") that configured this SDK mount.
   * Validated server-side and silently dropped when stale — never fails a
   * submission.
   */
  workflowId?: string;
  /** The org's user reference → Entity.externalUserId at the seam (not matched). */
  userId?: string;
  /**
   * The resumable session this submission belongs to (from `session.start`).
   * NOT a credential — auth is still the API key — just the progress container
   * the finished verification links back to. Dropped server-side when it isn't
   * the caller's, on the same principle as `workflowId`.
   */
  sessionId?: string;
  /**
   * The Presence Intelligence method that ran, so prop-configured mounts bill
   * the right per-method component. A published workflow's livenessMode always
   * wins over this server-side. Absent ⇒ gestures.
   */
  livenessMode?: 'gestures' | 'flash' | 'both' | 'passive';
  flashSequenceLength?: number;
  deviceIntelligence?: boolean;
  /** What kind of proof-of-address document `mediaIds.proofOfAddress` is. */
  proofOfAddressType?: 'utility_bill' | 'bank_statement' | 'tenancy_agreement' | 'government_document' | 'other';
  /** ISO-2 of the country the proof of address is from (absent = the verification's). */
  proofOfAddressCountry?: string;
  /** Supporting documents held on file — `{ type, mediaId }` per upload. */
  supportingDocuments?: Array<{ type: string; mediaId: string }>;
  /**
   * Smart-address submission (Address Intelligence): the claimed pin plus the
   * optional one-shot device fix taken at confirmation (attestPresence). The
   * server drops the block when the workflow's address step is off.
   */
  address?: {
    lat: number;
    lng: number;
    accuracy?: number;
    directions?: string;
    label?: string;
    propertyName?: string;
    propertyNumber?: string;
    street?: string;
    /** The edit-details claims: unit + area/region corrections. */
    unit?: string;
    neighbourhood?: string;
    city?: string;
    state?: string;
    postcode?: string;
    streetView?: { panoId: string; heading: number; pitch: number; fov: number };
    deviceLat?: number;
    deviceLng?: number;
    deviceAccuracy?: number;
    capturedAt?: string;
    /** Save this address to the person's own Toden address book (the box on
     *  the review step, unticked by default). */
    book?: { save: boolean; photo: boolean; directions: boolean };
  };
  /**
   * A saved address the person picked from their Toden address book instead
   * of entering one: the one-time grant from {@link addressBookAddresses} and
   * the address they chose. Sent INSTEAD of `address`.
   */
  addressBookReuse?: { grant: string; entryId: string };
  userData?: {
    firstName?: string;
    lastName?: string;
    dateOfBirth?: string;
    /** The applicant's email, when the integrator passed one. */
    email?: string;
  };
  /** Extra-info questionnaire answers, validated server-side against the published definition. */
  questionnaire?: Record<string, string | number | boolean | string[]>;
  /**
   * The bank account step's account (lib/bank-account.ts): in the ID's (or the
   * registry's) country, at a bank from GET /bank-account/banks. Sent only when
   * the flow asked and the person named one.
   */
  bankAccount?: import('../lib/bank-account').BankAccountPayload;
  /**
   * Contact-verification proof tokens (minted by `POST /contact/check`).
   * Single-use; the server validates + claims them onto the verification —
   * an invalid/expired proof is dropped, a workflow-required missing one 422s.
   */
  contact?: { emailToken?: string; phoneToken?: string };
  /** Captured media references. A business (KYB) submission carries only the
   *  premises entrance photo (`addressPhoto`), beside the premises pin. */
  mediaIds?: {
    documentFront?: string;
    documentBack?: string;
    selfie?: string;
    documentFrontVideo?: string;
    documentBackVideo?: string;
    livenessVideo?: string;
    proofOfAddress?: string;
    addressPhoto?: string;
    /** Silent capture frames, numbered by capture order with no gaps. */
    silentCapture1?: string;
    silentCapture2?: string;
    silentCapture3?: string;
  };
  metadata: {
    requestId: string;
    device?: Record<string, unknown>;
    [key: string]: unknown;
  };
}

export interface VerifyResponse {
  verificationId: string;
  status: 'pending';
  /**
   * Business submissions only: the KeyPerson id minted for the applicant when
   * the workflow requires applicant verification. The SDK immediately submits
   * the applicant's own INDIVIDUAL verification with
   * `metadata.userId = applicantKeyPersonId` so the server links it back.
   */
  applicantKeyPersonId?: string | null;
  /** Business submissions only: copyable verification links for the key people
   *  the applicant listed — shown on the success screen to send on. */
  keyPeopleInvites?: Array<{ keyPersonId: string; name: string; inviteUrl: string }>;
}

/**
 * Minimal, publishable-safe status from `GET /api/v1/status/:id`.
 *
 * Because this is reachable with the publishable (`pk_`) key the SDK carries, it
 * intentionally contains NO PII, match scores, or result data — only the
 * lifecycle state and (on non-success) the org-safe failure reason. To read the
 * full result + extracted biodata, call `GET /api/v1/verifications/:id` from
 * your backend with a SECRET (`sk_`) key — never ship a secret key in the SDK.
 */
/**
 * The one status vocabulary, shared by `GET /api/v1/status/:id`, the
 * secret-key result route and every verification webhook.
 *
 * `status` is what happened; `checkStatus` beside it is what the CHECKS found.
 * They differ when a person overrode the automated result: `approved` with
 * `checkStatus: 'failed'` means somebody accepted the applicant despite a
 * failed check, and the reason says what they accepted them despite.
 */
export type SessionStatus =
  | 'not_started'
  | 'in_progress'
  | 'processing'
  | 'in_review'
  | 'awaiting_resubmission'
  | 'approved'
  | 'declined'
  | 'abandoned'
  | 'expired'
  // The organisation cancelled the session; terminal until uncancelled.
  | 'cancelled'
  | 'error';

export interface VerificationStatusResponse {
  verificationId: string;
  status: SessionStatus;
  /** What the CHECKS found, unchanged by any later decision. */
  checkStatus?: 'pending' | 'verified' | 'failed' | 'not_found' | 'error';
  reason?: string | null;
  reasonCode?: string | null;
  /**
   * How the identity was (or will be) established, on pending/verified rows:
   * `'chip'` (NFC eMRTD read), `'gov_db'` (government-database lookup), or
   * `'document'` (Document Intelligence — OCR + selfie↔document-portrait
   * facial compare; the Global Documents path).
   */
  assuranceLevel?: 'chip' | 'gov_db' | 'document';
  createdAt: string;
  completedAt?: string;
}

export interface SdkConfigIdType {
  country: string;
  idType: string;
  /** Display name (e.g. "International Passport") — the source of truth for
   *  pairs the SDK has no local definition for (Global Documents). */
  label?: string;
  /** false = number-only ID (the user types the number, no document scan). */
  requiresDocumentCapture?: boolean;
  /** How many document sides to scan (document-capture IDs). */
  scanSides?: 'front_only' | 'front_and_back';
  /** Whether the document carries an NFC-readable chip (native SDKs only). */
  supportsNfc?: boolean;
  features: {
    documentVerification: boolean;
    livenessCheck: boolean;
    govDbCheck: boolean;
  };
}

/** Org branding configured server-side, returned with the SDK config. */
/**
 * The footer attribution, resolved server-side from the published workflow.
 * `custom` replaces the Myaza Trust lockup with the organisation's own logo.
 */
export type SdkTrustAttribution =
  | { mode: 'myaza' }
  | { mode: 'custom'; logo: string; logoDark?: string; companyName?: string };

export interface SdkConfigBranding {
  /** Public URL of the org's logo, if one is configured. */
  logo?: string;
  /** Org display name. */
  companyName?: string;
  /** Org brand color (hex). */
  primaryColor?: string;
  /** Server-resolved footer attribution. Missing on older servers, which means Myaza. */
  trustAttribution?: SdkTrustAttribution;
}

export interface SdkConfigResponse {
  environment: 'DEVELOPMENT' | 'SANDBOX' | 'PRODUCTION';
  idTypes: SdkConfigIdType[];
  /**
   * Org branding (logo, name, color). Surfaced so the SDK can render the org's
   * own logo when the consumer sets `appearance.logo = 'default'`.
   */
  branding?: SdkConfigBranding;
  /**
   * The visitor's country, guessed from their IP address.
   *
   * A DEFAULT for country fields nothing else answers — never evidence, and
   * null whenever the address cannot be placed (local development, a private
   * address, no geo database deployed). Anything that matters reads the
   * country the applicant confirmed.
   */
  geoCountry?: string | null;
  /** Whether the platform's forward address search is available (the address
   *  step shows its search box only when it is). */
  addressSearch?: boolean;
  /** Which search backend: 'autocomplete' (Places, as-you-type) or 'basic'
   *  (explicit-submit). Absent when addressSearch is false. */
  addressSearchMode?: 'autocomplete' | 'basic';
  /** Framed Google-map picker URL for embedded mounts (grant-carrying; absent
   *  when the platform has no maps key or the request had no Origin). */
  mapsFrameUrl?: string | null;
  /** The Toden address book on this organisation: `save` offers the box that
   *  saves the confirmed address to the person's own book, `reuse` the step
   *  that lets them pick one they saved before. */
  addressBook?: { save: boolean; reuse: boolean };
  /**
   * The platform's off switch for the camera colour check: `false` when off
   * for the organisation, absent when on (lib/camera-colour-switch.ts).
   */
  cameraColourCheck?: boolean;  /** The tester's result card (lib/test-result.ts): `true` only in Sandbox and Development while the platform switch is on, absent otherwise. */
  testResultPicker?: boolean;
}

/** One Places autocomplete suggestion. */
export interface PlaceSuggestion {
  placeId: string;
  mainText: string;
  secondaryText: string;
}

/** A picked suggestion, resolved to coordinates + structured pieces. */
export interface ResolvedPlace {
  lat: number;
  lng: number;
  houseNumber: string | null;
  road: string | null;
  formatted: string | null;
  area?: string | null;
  city?: string | null;
  state?: string | null;
  postcode?: string | null;
  /** ISO-2 of the picked address's own country — the declaration derives
   *  from the address, never from a configured seed. */
  country?: string | null;
}

/** The pin's address broken down — what the details sheet displays as rows. */
export interface AddressParts {
  street?: string | null;
  area?: string | null;
  city?: string | null;
  state?: string | null;
  postcode?: string | null;
  /** ISO-2 of the pin's own place, from the reverse geocode. */
  country?: string | null;
}

export interface AddressReverseResult {
  line: string | null;
  road: string | null;
  parts?: AddressParts | null;
}

/** One forward-search candidate for the address step's search box. */
export interface AddressSearchHit {
  label: string;
  lat: number;
  lng: number;
  houseNumber: string | null;
  road: string | null;
}

// ---------------------------------------------------------------------------
// Verification Flows (dashboard-built SDK configuration templates)
// ---------------------------------------------------------------------------

/**
 * The serialized template config a published flow carries — the same shape a
 * handoff `configSnapshot` uses, minus the runtime fields (userId/userData/
 * metadata), which always come from the consumer's code.
 */
export interface WorkflowConfigPayload {
  /**
   * What the workflow verifies. Absent = 'individual'. Business (KYB)
   * workflows use the `business` block below instead of country/idTypes.
   */
  subjectType?: 'individual' | 'business';
  /** Workflow scope — what the flow verifies (absent = full verification).
   *  Scoped submissions carry the scope's marker idType. */
  scope?: string;
  /** Business (KYB) configuration — present when `subjectType === 'business'`. */
  business?: {
    /** ISO-2 registry country (NOT limited to the individual catalogue). */
    country: string;
    /** Offered product keys (absent = ['business']). */
    products?: string[];
    requireRegistrationName?: boolean;
    /** Search by company name on the details step (absent = on). */
    nameSearch?: boolean;
    /** Key-people (director/owner) verification configuration. */
    keyPeople?: import('../types/business').WorkflowKeyPeopleConfig;
    /** Supporting-document collection configuration. */
    documents?: import('../types/business').WorkflowBusinessDocumentsConfig;
    /** Applicant (submitter) identity verification configuration. */
    applicant?: import('../types/business').WorkflowBusinessApplicantConfig;
  };
  /** Absent for business workflows — the business block carries its own country. */
  country?: string;
  /** Multi-region: per-country ID types (validation toggles are server-enforced),
   *  plus each country's multi-ID per-verification allowlists. */
  countries?: Array<{ country: string; idTypes?: string[]; multiIdSlots?: Array<{ idTypes?: string[] }>; multiId?: boolean }>;
  idTypes?: string[];
  /** Where a multi-country flow picks the country (lib/id-selection-layout.ts). */
  idSelectionLayout?: 'combined' | 'separate';
  /** Multi-ID POLICY (per-country ID offerings live on `countries[]`). */
  multiId?: { count: number; minPassed: number };
  enableSelfie?: boolean;
  enableDocumentCapture?: boolean;
  allowDocumentUpload?: boolean;
  /** Live camera scan for documents. Default true; false makes capture upload only. */
  allowDocumentScan?: boolean;
  documentReview?: boolean;
  documentAudio?: boolean;
  livenessAudio?: boolean;
  enableLiveness?: boolean;
  /** Presence Intelligence method: gestures (default) | flash | both. */
  livenessMode?: string;
  flashSequenceLength?: number;
  /** Maximum liveness attempts, 1 to 3, or false for none; absent = 3. */
  maxLivenessAttempts?: number | false;
  /** Light theme while the liveness camera is on. On unless `false`. */
  livenessBrightScreen?: boolean;
  /** A face icon acts out each liveness gesture. On unless `false`. */
  livenessGestureGuide?: boolean;
  /** Which liveness gestures are asked for. Unset is `classic`. */
  livenessGestureSet?: 'directions' | 'classic';
  /** How many head directions a run asks for with `directions`: 2 to 4, unset
   *  is 3. Every run includes a head turn, left or right. */
  livenessDirectionCount?: number;
  /** Show the captured selfie, with Retake and Continue, before moving on.
   *  Off unless `true`; the liveness capture otherwise hands straight over. */
  selfieReview?: boolean;
  /** "Continue on your phone" desktop QR gate. On by default; false disables it. */
  deviceHandoff?: boolean;
  /** The consent (welcome) screen the flow opens on; false skips it. */
  consentStep?: boolean;
  /** Silent capture of unposed photos from the front camera. On unless false. */
  silentCapture?: boolean;
  /** The biometric scopes' flow options (review / delivery / Done). */
  biometric?: import('../lib/biometric-options').BiometricFlowConfig;
  /** Device + IP analysis. On by default; false skips it and its charge. */
  deviceIntelligence?: boolean;
  /** Mobile-only: the flow may not run on a desktop (hardware-confirmed). Off by default. */
  requireMobileDevice?: boolean;
  voiceGuidance?: unknown;
  showThemeToggle?: boolean;
  /** Header progress style: 'steps' (default) | 'bar'. Loose, like livenessMode. */
  progressStyle?: string;
  fullScreen?: boolean;
  disableClose?: boolean;
  appearance?: Record<string, unknown>;
  consent?: Record<string, unknown>;
  success?: Record<string, unknown>;
  /** Custom copy by language then key (see i18n/). */
  texts?: Record<string, Record<string, string>>;
  /** The language asked for (a code, or `auto` for the person's own), so the phone continues in it. */
  language?: string;
  /** Whether the person may change the language from the header. */
  languageSelector?: boolean;
  /**
   * The platform's off switch for the camera colour check
   * (lib/camera-colour-switch.ts): `false` when switched off for the
   * organisation, absent when on. Served by Core only, never an integrator
   * option, and never copied from props.
   */
  cameraColourCheck?: boolean;
  /** The tester's result card (lib/test-result.ts): served by Core only, `true` in Sandbox and Development while the switch is on. */
  testResultPicker?: boolean;
  /** Contact verification step configurations (email/phone OTP). */
  emailVerification?: {
    enabled?: boolean;
    required?: boolean;
    codeLength?: number;
    maxAttempts?: number;
    inputStyle?: 'segmented' | 'text';
    alphanumericCode?: boolean;
    /** Decline the session when a code's attempts run out (default false: the applicant can request a new code). */
    declineOnLastAttempt?: boolean;
    corporateOnly?: boolean;
  };
  phoneVerification?: {
    enabled?: boolean;
    required?: boolean;
    codeLength?: number;
    maxAttempts?: number;
    inputStyle?: 'segmented' | 'text';
    alphanumericCode?: boolean;
    /** Decline the session when a code's attempts run out (default false: the applicant can request a new code). */
    declineOnLastAttempt?: boolean;
    channels?: Array<'sms' | 'whatsapp'>;
    defaultCountry?: string;
  };
  /** Extra-info questionnaire definition (compliance declarations). */
  questionnaire?: { title?: string; description?: string; fields: unknown[] };
  /** Proof of Address step configuration. */
  proofOfAddress?: { enabled?: boolean; documentTypes?: string[]; maxAgeDays?: number };
  /** Supporting documents held on file (per-document ID scoping). */
  supportingDocuments?: import('../types/config').SupportingDocumentsConfig;
  addressCollection?: { enabled?: boolean; requirePin?: boolean; photo?: string; directions?: string; attestPresence?: boolean };
  /** NFC chip verification configuration (native SDKs; web = preview only). */
  nfc?: { enabled?: boolean; idTypes?: string[]; allowSkip?: boolean };
  assetsBasePath?: string;
}

/** Response from `GET /api/v1/workflows/:workflowId` — one round trip hydrates the SDK. */
/**
 * A KYB workflow's mapped APPLICANT workflow (business.applicant.workflowId),
 * resolved server-side: the individual workflow whose capture template overlays
 * the applicant's own KYC leg, and whose id is stamped on that submission.
 */
export interface ApplicantWorkflowPayload {
  id: string;
  name: string;
  version: number;
  config: WorkflowConfigPayload;
}

export interface WorkflowResolutionResponse {
  /** The served flow and its published version (the server's key is `workflow`). */
  workflow: { id: string; name: string; version: number };
  config: WorkflowConfigPayload;
  environment: 'DEVELOPMENT' | 'SANDBOX' | 'PRODUCTION';
  /** Org allowlist + per-ID feature flags (same shape as /config). */
  idTypes: SdkConfigIdType[];
  branding?: SdkConfigBranding;
  /** The address-capability fields /config carries — mirrored here because a
   *  workflowId mount skips /config, and without them a workflow embed lost
   *  the framed Google map, the address search box, and the geo default. */
  geoCountry?: string | null;
  addressSearch?: boolean;
  addressSearchMode?: 'autocomplete' | 'basic';
  mapsFrameUrl?: string | null;
  /** The Toden address book on this organisation: `save` offers the box that
   *  saves the confirmed address to the person's own book, `reuse` the step
   *  that lets them pick one they saved before. */
  addressBook?: { save: boolean; reuse: boolean };
  /** KYB only: the mapped applicant workflow, when configured and resolvable. */
  applicantWorkflow?: ApplicantWorkflowPayload | null;
}

// ---------------------------------------------------------------------------
// Device handoff (continue-on-phone)
// ---------------------------------------------------------------------------

/**
 * Snapshot of the consumer's config the desktop sends to mint a handoff
 * session. The phone re-renders the same flow from it. `userData` is included
 * so the greeting and consent tokens work on the phone — the token URL is
 * already the secret, so the risk profile is the same as a magic link.
 */
export interface HandoffSessionSnapshot {
  /** Absent for business (KYB) sessions — `business.country` carries theirs. */
  country?: string;
  /** Workflow scope — what the session's flow verifies (absent = full). */
  scope?: string;
  /** Company details the org already held when the session was minted. */
  businessPrefill?: { registrationNumber?: string; registrationName?: string };
  /** What the session verifies. Absent = 'individual'. */
  subjectType?: 'individual' | 'business';
  /** Business (KYB) configuration — present when `subjectType === 'business'`. */
  business?: {
    country: string;
    products?: string[];
    requireRegistrationName?: boolean;
    keyPeople?: import('../types/business').WorkflowKeyPeopleConfig;
    documents?: import('../types/business').WorkflowBusinessDocumentsConfig;
    applicant?: import('../types/business').WorkflowBusinessApplicantConfig;
  };
  /**
   * Attribution ride-along when the desktop SDK was configured by a published
   * flow — the server validates it and stamps it on the session (it is NOT
   * part of the rendered config).
   */
  workflowId?: string;
  /** Multi-region configuration (per-country ID types + multi-ID allowlists). */
  countries?: Array<{ country: string; idTypes?: string[]; multiIdSlots?: Array<{ idTypes?: string[] }>; multiId?: boolean }>;
  idTypes?: string[];
  /** Where a multi-country flow picks the country (lib/id-selection-layout.ts). */
  idSelectionLayout?: 'combined' | 'separate';
  /**
   * The country the app (or the link) named for this person, and whether the
   * flow is fixed to it (lib/app-country.ts). Carried on the session so a
   * phone that continues it gets the same country: the server keeps a
   * workflow's own config and would otherwise drop what the app said.
   */
  appCountry?: string;
  lockCountry?: boolean;
  /** Multi-ID POLICY (per-country ID offerings live on `countries[]`). */
  multiId?: { count: number; minPassed: number };
  /** Reviewer sent this session back — walk only these steps. */
  resubmit?: { steps: string[]; message?: string | null };
  enableSelfie?: boolean;
  enableDocumentCapture?: boolean;
  allowDocumentUpload?: boolean;
  /** Live camera scan for documents. Default true; false makes capture upload only. */
  allowDocumentScan?: boolean;
  documentReview?: boolean;
  documentAudio?: boolean;
  livenessAudio?: boolean;
  enableLiveness?: boolean;
  /** Presence Intelligence method: gestures (default) | flash | both. */
  livenessMode?: string;
  flashSequenceLength?: number;
  /** Maximum liveness attempts, 1 to 3, or false for none; absent = 3. */
  maxLivenessAttempts?: number | false;
  /** Light theme while the liveness camera is on. On unless `false`. */
  livenessBrightScreen?: boolean;
  /** A face icon acts out each liveness gesture. On unless `false`. */
  livenessGestureGuide?: boolean;
  /** Which liveness gestures are asked for. Unset is `classic`. */
  livenessGestureSet?: 'directions' | 'classic';
  /** How many head directions a run asks for with `directions`: 2 to 4, unset
   *  is 3. Every run includes a head turn, left or right. */
  livenessDirectionCount?: number;
  /** Show the captured selfie, with Retake and Continue, before moving on.
   *  Off unless `true`; the liveness capture otherwise hands straight over. */
  selfieReview?: boolean;
  /** "Continue on your phone" desktop QR gate. On by default; false disables it. */
  deviceHandoff?: boolean;
  /** The consent (welcome) screen the flow opens on; false skips it. */
  consentStep?: boolean;
  /** Silent capture of unposed photos from the front camera. On unless false. */
  silentCapture?: boolean;
  /** The biometric scopes' flow options (review / delivery / Done). */
  biometric?: import('../lib/biometric-options').BiometricFlowConfig;
  /** Device + IP analysis. On by default; false skips it and its charge. */
  deviceIntelligence?: boolean;
  /** Mobile-only: the flow may not run on a desktop (hardware-confirmed). Off by default. */
  requireMobileDevice?: boolean;
  voiceGuidance?: unknown;
  showThemeToggle?: boolean;
  /** Header progress style: 'steps' (default) | 'bar'. Loose, like livenessMode. */
  progressStyle?: string;
  fullScreen?: boolean;
  disableClose?: boolean;
  appearance?: Record<string, unknown>;
  consent?: Record<string, unknown>;
  success?: Record<string, unknown>;
  /** Custom copy by language then key (see i18n/). */
  texts?: Record<string, Record<string, string>>;
  /** The language asked for (a code, or `auto` for the person's own), so the phone continues in it. */
  language?: string;
  /** Whether the person may change the language from the header. */
  languageSelector?: boolean;
  /**
   * The platform's off switch for the camera colour check, on a snapshot Core
   * serves (/session/start, the hosted bootstrap): `false` when off, absent
   * when on (lib/camera-colour-switch.ts). Never sent by the SDK.
   */
  cameraColourCheck?: boolean;
  /** The tester's result card (lib/test-result.ts), on a snapshot Core serves. Never sent by the SDK. */
  testResultPicker?: boolean;
  /** Contact verification step configurations (email/phone OTP). */
  emailVerification?: {
    enabled?: boolean;
    required?: boolean;
    codeLength?: number;
    maxAttempts?: number;
    inputStyle?: 'segmented' | 'text';
    alphanumericCode?: boolean;
    /** Decline the session when a code's attempts run out (default false: the applicant can request a new code). */
    declineOnLastAttempt?: boolean;
    corporateOnly?: boolean;
  };
  phoneVerification?: {
    enabled?: boolean;
    required?: boolean;
    codeLength?: number;
    maxAttempts?: number;
    inputStyle?: 'segmented' | 'text';
    alphanumericCode?: boolean;
    /** Decline the session when a code's attempts run out (default false: the applicant can request a new code). */
    declineOnLastAttempt?: boolean;
    channels?: Array<'sms' | 'whatsapp'>;
    defaultCountry?: string;
  };
  /** Extra-info questionnaire definition (compliance declarations). */
  questionnaire?: { title?: string; description?: string; fields: unknown[] };
  /** The workflow's bank account step (lib/bank-account.ts). */
  bankAccount?: import('../lib/bank-account').WorkflowBankAccountConfig;
  /** Proof of Address step configuration. */
  proofOfAddress?: { enabled?: boolean; documentTypes?: string[]; maxAgeDays?: number };
  /** Supporting documents held on file (per-document ID scoping). */
  supportingDocuments?: import('../types/config').SupportingDocumentsConfig;
  addressCollection?: { enabled?: boolean; requirePin?: boolean; photo?: string; directions?: string; attestPresence?: boolean };
  /** NFC chip verification configuration (native SDKs; web = preview only). */
  nfc?: { enabled?: boolean; idTypes?: string[]; allowSkip?: boolean };
  metadata?: Record<string, string>;
  /** Opaque org user reference — rides the snapshot like metadata (not PII). */
  userId?: string;
  /** `email` and `phone` fill the contact steps on the phone too. */
  userData?: { firstName?: string; lastName?: string; dateOfBirth?: string; email?: string; phone?: string };
  assetsBasePath?: string;
  /**
   * "Use your phone instead" at a capture step: the steps the phone takes, and
   * whether it then gives the flow back to the computer (lib/phone-capture.ts).
   * Kept by the server only on a phone session bound to this attempt.
   */
  handBack?: PhoneCaptureHandBack;
}

/** The capture steps a phone takes for the computer, and what happens after them. */
export interface PhoneCaptureHandBack {
  steps: Array<'document-capture' | 'liveness' | 'proof-of-address' | 'business-documents' | 'supporting-documents'>;
  /** `return`: the computer carries on after the steps. `finish`: the phone finishes the verification. */
  after: 'return' | 'finish';
}

/** Response from `POST /api/v1/session`. */
/** Response from `POST /api/v1/session/start` for embedded attempts. */
export interface StartSessionResponse {
  sessionId: string;
  expiresAt: string;
  resumed: boolean;
  /** Where the user got to, when resuming. Media references are already
   *  pruned server-side of anything that has since expired. */
  progress?: {
    step?: string;
    mediaIds?: Record<string, string>;
    data?: Record<string, unknown>;
  };
  /** A committed KYB application still waiting on its applicant leg
   *  (lib/resumed-application.ts). */
  applicantKeyPersonId?: string;
  parentVerificationId?: string;
  parentRequestId?: string;
  /**
   * The flow this attempt was started with, as the server recorded it. A phone
   * handoff is only bound to this attempt when it matches what this mount is
   * showing (lib/embedded-handoff-root.ts).
   */
  configSnapshot?: HandoffSessionSnapshot;
  /**
   * The published workflow version `configSnapshot` is, null for a
   * prop-configured mount. A resumed session at another version than the one
   * the mount resolved runs this one (lib/pinned-flow.ts).
   */
  workflowVersion?: number | null;
  /**
   * The applicant-leg workflow recorded with the attempt. `null` is an answer:
   * the attempt has none, and one published later must not be picked up.
   */
  applicantWorkflow?: ApplicantWorkflowPayload | null;
}

export interface CreateHandoffSessionResponse {
  sessionId: string;
  /** Human-typable / copyable short code (display only). */
  code: string;
  /** Full hosted-page URL the QR encodes. */
  url: string;
  expiresAt: string;
}

/** `returned`: a capture phone took the photos and gave the flow back to this device. */
export type HandoffSessionStatus = 'pending' | 'opened' | 'submitted' | 'expired' | 'declined' | 'returned';

/** Response from `GET /api/v1/session/:sessionId` (desktop poll, no PII). */
export interface HandoffSessionStatusResponse {
  status: HandoffSessionStatus;
  /** Where to carry on, on `returned`: the phone's progress, pruned like a resume's. */
  progress?: {
    step?: string;
    mediaIds?: Record<string, string>;
    data?: Record<string, unknown>;
  };
  verificationId?: string;
  verificationStatus?: VerificationStatusResponse['status'];
  /** Why the session was declined (`contact_attempts_exceeded`), on `DECLINED`. */
  reasonCode?: string;
  /** The server's own sentence for a declined session, when it sends one. */
  message?: string;
  /**
   * True on a capture phone's own session once the computer took the
   * verification back ("Use this computer instead"): the phone shows that it
   * ended, and the server refuses anything it sends.
   */
  continuedOnComputer?: boolean;
}

/** Response from `GET /api/v1/session/by-token/:token/bootstrap` (phone side). */
export interface HandoffBootstrapResponse {
  /**
   * The session's own id.
   *
   * A hosted mount holds only the opaque token, so this is the only way it can
   * learn the id — and without it progress saving is silently a no-op, which is
   * exactly what happened: every hosted link lost the applicant's work.
   */
  sessionId: string;
  /** Where the applicant got to last time, when they are coming back. */
  progress?: {
    step?: string;
    mediaIds?: Record<string, string>;
    data?: Record<string, unknown>;
  };
  environment: 'DEVELOPMENT' | 'SANDBOX' | 'PRODUCTION';
  configSnapshot: HandoffSessionSnapshot;
  branding?: SdkConfigBranding;
  /**
   * The visitor's country, guessed from their IP address.
   *
   * A DEFAULT for country fields nothing else answers — never evidence, and
   * null whenever the address cannot be placed (local development, a private
   * address, no geo database deployed). Anything that matters reads the
   * country the applicant confirmed.
   */
  geoCountry?: string | null;
  /**
   * Myaza's Google Maps browser key for the address step — HOSTED pages only
   * (the key is referrer-restricted to the hosted origin, so /config never
   * carries one; embeds render the built-in OpenStreetMap picker instead).
   */
  googleMapsBrowserKey?: string | null;
  /** Whether the platform's forward address search is available. */
  addressSearch?: boolean;
  /** Which search backend ('autocomplete' | 'basic'); absent when none. */
  addressSearchMode?: 'autocomplete' | 'basic';
  /** The Toden address book on this organisation: `save` offers the box that
   *  saves the confirmed address to the person's own book, `reuse` the step
   *  that lets them pick one they saved before. */
  addressBook?: { save: boolean; reuse: boolean };
  /** Org allowlist + per-ID feature flags (same shape as /config). */
  idTypes: SdkConfigIdType[];
  expiresAt: string;
  /** KYB only: the mapped applicant workflow, when configured and resolvable. */
  applicantWorkflow?: ApplicantWorkflowPayload | null;
  /**
   * KYB only, when the business half already committed and the applicant's
   * own verification has not: the applicant KeyPerson, the parent business
   * verification, and its request id (replayed; lib/resumed-application.ts).
   */
  applicantKeyPersonId?: string;
  parentVerificationId?: string;
  parentRequestId?: string;
}

/** One person a submitted KYB application is still waiting on. */
export interface AwaitingPersonPayload {
  id: string;
  name: string;
  role: string;
  ownershipPct: number | null;
  /** ISO-2, or null when the register gave free text no flag matches. */
  country: string | null;
  status: 'verified' | 'failed' | 'submitted' | 'pending' | 'not_needed';
  /** Null once their check is done, or when they never needed one. */
  inviteUrl: string | null;
  isApplicant: boolean;
  /** A company completes a KYB application, not a KYC - the list labels it so. */
  isCorporate?: boolean;
  /** Added from the company's own documents, not listed by the applicant. */
  foundInDocuments?: boolean;
}

/**
 * A finished session, rebuilt for the applicant who comes back to their link.
 *
 * None of the in-memory state behind the live success screen survives the tab
 * closing, so the server rebuilds it — including each key person's CURRENT
 * status, which is the point: the people this screen names go and verify after
 * it was first shown.
 */
/**
 * What happened to the application, as the applicant is told it.
 *
 * Coarser than the server's own status vocabulary: `in_review` and `processing`
 * are one thing to the person waiting. `error` is kept apart from `declined`
 * because a fault on our side is not a judgement about their business.
 */
export type ApplicantOutcome = 'submitted' | 'approved' | 'declined' | 'action_needed' | 'error';

export interface CompletedSessionSummary {
  status: 'completed';
  /** Absent on an older server, which only ever reported the submission. */
  outcome?: ApplicantOutcome;
  /**
   * The organisation cancelled this application. Read BEFORE `outcome`, which
   * stays `error` for it so an older client keeps showing what it always did.
   * Absent on an older server (lib/session-cancelled.ts summaryIsCancelled).
   */
  cancelled?: boolean;
  /**
   * Whether `keyPeople` is FINAL.
   *
   * The register is reconciled against what the applicant typed after they
   * submit, so an early read is a first draft: it can be missing people they
   * never listed and have the wrong roles for those they did. A surface that
   * renders the list once waits for this rather than showing the draft and
   * correcting it underneath the reader. Absent on an older server, where the
   * value was inferred from polling instead.
   */
  keyPeopleSettled?: boolean;
  /**
   * Shareholders from the register are still on their way: they will join
   * `keyPeople`, with invite links, when they arrive. A surface showing the
   * list keeps re-reading while this is true. Absent on an older server.
   */
  keyPeopleOwnershipPending?: boolean;
  /** The submission carried an address pin — a presence check could really
   *  have started. Absent on an older server. */
  addressCollected?: boolean;
  /** User-safe prose, present on outcomes the applicant can act on. */
  reason?: string | null;
  reasonCode?: string | null;
  environment: 'DEVELOPMENT' | 'SANDBOX' | 'PRODUCTION';
  configSnapshot: HandoffSessionSnapshot;
  branding?: SdkConfigBranding;
  subjectType: 'individual' | 'business';
  businessName: string | null;
  keyPeople: AwaitingPersonPayload[];
}

// The mimeType values the server accepts (image vs. video). Must mirror the
// server's upload allowlist exactly.
const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const VIDEO_MIME_TYPES = ['video/webm', 'video/mp4'] as const;

// Drop codec params from a blob's type (e.g. "video/webm;codecs=vp9" ->
// "video/webm") and fall back to a sane default per media kind when the value
// isn't one the server recognizes.
function normalizeMimeType(blobType: string, type: MediaUploadType): string {
  const base = (blobType.split(';')[0] || '').trim().toLowerCase();
  const isVideo = type.endsWith('_video');
  // Proof-of-address + business documents may be PDFs (statements, certificates).
  if ((type === 'proof_of_address' || type === 'business_document') && base === 'application/pdf') return base;
  const allowed: readonly string[] = isVideo ? VIDEO_MIME_TYPES : IMAGE_MIME_TYPES;
  if (allowed.includes(base)) return base;
  return isVideo ? 'video/webm' : 'image/jpeg';
}

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/webm': 'webm',
  'video/mp4': 'mp4',
  'application/pdf': 'pdf',
};

// Wrap the blob as a named File with a clean mimeType so the multipart part
// carries a Content-Type the server recognizes (a bare Blob is sent as "blob"
// with whatever raw type it had, codec params and all).
function toUploadFile(file: Blob, type: MediaUploadType): File {
  const mimeType = normalizeMimeType(file.type, type);
  return new File([file], `${type}.${MIME_EXTENSIONS[mimeType]}`, { type: mimeType });
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

/** Browsers refuse a keepalive request whose body is 64 KB or more; a margin under it. */
const KEEPALIVE_MAX_BYTES = 60 * 1024;

/**
 * fetch, recording on the journey a request that never reached the server
 * (offline, DNS, a timeout) before rethrowing it (lib/journey.ts). An HTTP
 * error answer resolves and is not recorded here.
 */
function reach(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, init).catch((err: unknown) => {
    recordNetworkFailure(err);
    throw err;
  });
}

/**
 * An upload's fetch (lib/upload-error.ts): not sent at all while the browser
 * reports no connection, so the upload error sheet says so at once rather
 * than after a wait, and given up after UPLOAD_TIMEOUT_MS so a stalled upload
 * never spins for ever. Both are recorded on the journey as a request that
 * never reached the server.
 */
async function sendUpload(url: string, init: RequestInit): Promise<Response> {
  if (browserOffline()) {
    const offline = new UploadOfflineError();
    recordNetworkFailure(offline);
    throw offline;
  }
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, UPLOAD_TIMEOUT_MS);
  try {
    return await reach(url, { ...init, signal: controller.signal });
  } catch (err) {
    throw timedOut ? new UploadTimeoutError() : err;
  } finally {
    clearTimeout(timer);
  }
}

export function createVerificationApi(baseUrl: string, apiKey: string) {
  const base = `${baseUrl}/api/v1`;
  const headers = baseHeaders(apiKey);

  // JSON request to our own server (verify, status, config). Adds the
  // Authorization + X-SDK-Version headers and a JSON content type when a body
  // is present.
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await reach(`${base}${path}`, {
      ...init,
      headers: {
        ...headers,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    });
    return handleResponse<T>(res);
  }

  // POST /upload/sample: Sandbox only. The server stores its own copy of the
  // picked sample as this caller's upload and answers its mediaId, exactly as
  // an upload would; the server refuses it outside Sandbox.
  async function pickSampleDocument(sampleId: string, type: MediaUploadType): Promise<string> {
    const res = await reach(`${base}/upload/sample`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json', ...uploadDeviceIdHeader() },
      body: JSON.stringify({ sampleId, type, ...uploadSessionField() }),
    });
    const { mediaId } = await handleResponse<UploadResponse>(res);
    return mediaId;
  }

  return {
    /** Where this client reaches the API (`<server>/api/v1`): the API's own images are loaded from here (lib/logo-on-api.ts). */
    apiBase: base,

    /**
     * The server's Sandbox sample documents, offered in place of a capture.
     * Sandbox only: the server refuses the list anywhere else.
     */
    async sampleDocuments(): Promise<SampleDocument[]> {
      const { samples } = await request<{ samples: SampleDocument[] }>('/sample-documents');
      // On the address this SDK reaches the API at, whatever the server calls itself.
      return samples.map((s) => ({ ...s, imageUrl: sampleImageOnApi(s.imageUrl, base) }));
    },

    /**
     * The published test IDs of one ID type, one per outcome, for the tester's
     * "Test data" picker (lib/test-ids.ts). Sandbox and Development only: the
     * server answers 404 anywhere else.
     */
    async sandboxTestIds(country: string, idType: string): Promise<SandboxTestId[]> {
      const query = new URLSearchParams({ country, idType });
      return sandboxTestIdsFrom(await request<unknown>(`/sandbox/test-ids?${query}`));
    },

    /**
     * The test numbers (for the dial-code `country`) or test emails, one per
     * delivery outcome, for the tester's "Test data" picker on the phone and
     * email steps (lib/test-contacts.ts). Sandbox and Development only: the
     * server answers 404 anywhere else.
     */
    async sandboxTestContacts(channel: TestContactChannel, country?: string | null): Promise<TestContact[]> {
      const query = new URLSearchParams({ channel });
      if (channel === 'phone' && country) query.set('country', country);
      return testContactsFrom(await request<unknown>(`/sandbox/test-contacts?${query}`), channel);
    },

    /**
     * Where the Toden voice clips for the spoken liveness prompts are served
     * (`{voiceAssetsUrl}/manifest.json`, then one clip per phrase). Public, no
     * key; see liveness/voice-clips.ts.
     */
    voiceAssetsUrl: `${base}/assets/voices`,

    /**
     * Start or resume this user's verification session.
     *
     * Safe to call on every open: the server returns the SAME session until it
     * is submitted or expires, keyed on the org's own user reference. Without a
     * `externalUserId` there is nothing to resume by, so each call starts fresh.
     *
     * The returned id is a progress container, not a credential — requests keep
     * authenticating with the API key.
     */
    async startSession(input: {
      externalUserId?: string;
      config?: Record<string, unknown>;
      workflowId?: string;
      /** Persistent device id — the anonymous-mount resume fallback. */
      deviceRef?: string;
      /** The same device block the submission sends, so the dashboard's
       *  in-progress row shows the device and SDK from the moment the SDK
       *  loads rather than after the applicant finishes (2026-09-08). */
      device?: Record<string, unknown>;
    }): Promise<StartSessionResponse> {
      return request('/session/start', { method: 'POST', body: JSON.stringify(input) });
    },

    /** The banks the bank account step offers in a country, with the code to send, and the fields that country needs from this holder. */
    async bankAccountBanks(
      country: string,
      holder: import('../lib/bank-account').BankAccountHolder = 'person',
    ): Promise<{ country: string; banks: Array<import('../lib/bank-account').Bank>; fields?: import('../lib/bank-account').BankAccountField[] }> {
      return request(`/bank-account/banks?country=${encodeURIComponent(country)}&holder=${holder}`);
    },

    /** Registry regions for a country. Empty when it has a single register. */
    async businessRegions(country: string): Promise<{ regions: { code: string; name: string }[] }> {
      return request(`/business/regions?country=${encodeURIComponent(country)}`);
    },

    /** The register country's company types, in their own names. Empty when none are known (lib/company-types.ts). */
    async businessCompanyTypes(country: string): Promise<{ companyTypes: string[] }> {
      return request(`/business/company-types?country=${encodeURIComponent(country)}`);
    },

    /**
     * Find a business by name. Free on most registers; where the register
     * charges per search the org pays, so the attempt session rides along (the
     * same id `businessSelect` sends) and the server answers refusals such as
     * `session_required` or `business_search_disabled` (lib/business-search.ts).
     */
    async businessSearch(params: BusinessSearchParams): Promise<{
      results: { name: string; registrationNumber: string; status?: string }[];
      source: string;
      /** USD decimal string the org was charged, or null. Not for the applicant. */
      charged?: string | null;
    }> {
      return request(`/business/search?${businessSearchQuery(params)}`);
    },

    /**
     * The registry check for the company they picked. This is the PAID step —
     * it confirms the business exists and brings its officers back, so the key
     * people question becomes "confirm these" rather than "recall these".
     *
     * `checked: false` is a normal outcome, not an error: the organisation
     * could not be charged, so the flow carries on without prefill and the
     * check happens at submission instead.
     */
    async businessSelect(body: {
      sessionId: string;
      country: string;
      subdivisionCode?: string;
      product?: string;
      registrationNumber: string;
      registrationName?: string;
      sandboxOutcome?: string;
    }): Promise<{
      checked: boolean;
      reason?: string;
      found?: boolean;
      charged?: boolean;
      business?: {
        name: string | null;
        registrationNumber: string;
        registrationDate: string | null;
        typeOfEntity: string | null;
        companyStatus: string | null;
        address: string | null;
        email: string | null;
        phone: string | null;
        taxId: string | null;
        vatNumber: string | null;
        natureOfBusiness: string | null;
        city: string | null;
        state: string | null;
        /**
         * The register has not sent the shareholders yet: `keyPeople` has no
         * owners, and the server adds them later. Absent on an older server.
         */
        ownershipPending?: boolean;
        keyPeople: Array<{
          name: string | null;
          designation: string | null;
          roles?: string[] | null;
          ownershipPct?: number | null;
          email?: string | null;
          isCorporate?: boolean | null;
          registrationNumber?: string | null;
        }>;
      } | null;
      /**
       * Only on `found: false` in a KYB flow: the company details the
       * applicant types in instead (company-details field keys, plus
       * `registrationName`). The flow then continues
       * (lib/business-register-gap.ts). Absent on an older server.
       */
      registerGap?: { requiredFields: string[] };
    }> {
      return request('/business/select', { method: 'POST', body: JSON.stringify(body) });
    },

    /**
     * Read an uploaded company document for the people it names, so the
     * key-people step opens with them filled in. Never blocks the flow:
     * `read: false` (with a reason) is a normal answer the caller ignores.
     */
    async businessDocumentPeople(body: {
      sessionId: string;
      mediaId: string;
      group?: string;
      type?: string;
      country: string;
      registrationNumber?: string;
      registrationName?: string;
    }): Promise<{
      read: boolean;
      reason?: string;
      documentType?: string;
      people?: Array<{
        name: string | null;
        designation: string | null;
        roles?: string[] | null;
        ownershipPct?: number | null;
        email?: string | null;
        isCorporate?: boolean | null;
        registrationNumber?: string | null;
      }>;
    }> {
      return request('/business/documents/people', { method: 'POST', body: JSON.stringify(body) });
    },

    /**
     * Save where the user has got to. Best-effort by contract — losing a save
     * costs the user some re-typing on resume, and must never interrupt them now.
     */
    async saveProgress(sessionId: string, progress: unknown, opts: { keepalive?: boolean } = {}): Promise<void> {
      const body = JSON.stringify(progress);
      await request(`/session/${encodeURIComponent(sessionId)}/progress`, {
        method: 'PUT',
        body,
        // keepalive outlives the page (a closed tab, a phone locking), but
        // browsers refuse a keepalive body over 64 KB; a bigger one goes as usual.
        ...(opts.keepalive && body.length < KEEPALIVE_MAX_BYTES ? { keepalive: true } : {}),
      });
    },

    /**
     * A small preview of an upload this session already holds, for a restored
     * step to show again (lib/restored-media.ts). Saved progress carries only
     * media ids, so after a resume or a phone's hand-back this is the only way
     * to the picture. The server sends a JPEG of at most 640px, never the
     * original and never a PDF, and only to the device that started the
     * session: the device reference the session start sent rides as
     * `X-Myaza-Device-Id`. Rejects on any refusal; the caller falls back to
     * the ticked page.
     */
    async sessionMediaPreview(sessionId: string, mediaId: string): Promise<Blob> {
      const device = persistentDeviceId();
      const res = await reach(
        `${base}/session/${encodeURIComponent(sessionId)}/media/${encodeURIComponent(mediaId)}`,
        { headers: { ...headers, ...(device ? { [DEVICE_ID_HEADER]: device } : {}) } },
      );
      if (!res.ok) await handleResponse<never>(res);
      return res.blob();
    },

    // Single multipart upload: the file bytes are POSTed to our server, which
    // stores them in R2 and returns the mediaId referenced later by /verify.
    async upload(file: Blob, type: MediaUploadType, opts: UploadOptions = {}): Promise<string> {
      // A Sandbox sample: nothing is sent, the server stores its own copy.
      if (opts.sampleId) return pickSampleDocument(opts.sampleId, type);
      const form = new FormData();
      // Send a named File with a normalized mimeType (codec params stripped) so
      // the multipart part's Content-Type matches the server's allowlist.
      form.append('file', toUploadFile(file, type));
      form.append('type', type);
      // Camera or file, shown on the result. A server that predates it ignores it.
      if (opts.capture) form.append('capture', opts.capture);
      // Which camera took it (lib/capture-cameras.ts), only for a live capture.
      const camera = uploadCamera(type, opts);
      if (camera) form.append('camera', camera);
      // The original's own details (lib/file-metadata): best effort, bounded,
      // never a reason to fail the upload. A server that predates it ignores it.
      const details = await uploadFileMetadata(file, type, opts);
      if (details) form.append('fileMetadata', JSON.stringify(details));
      // The attempt session, so the server can count a document's retries.
      appendUploadSession(form);

      // Don't set Content-Type — the browser adds the multipart boundary itself.
      // The per-install id rides every upload (Device Intelligence; omitted
      // when the workflow turns it off or storage holds no id).
      const res = await sendUpload(`${base}/upload`, {
        method: 'POST',
        headers: { ...headers, ...uploadDeviceIdHeader() },
        body: form,
      });
      const { mediaId } = await handleResponse<UploadResponse>(res);
      return mediaId;
    },

    /**
     * Save a signature drawn on screen. The server draws the image from the
     * strokes and stores it as a supporting document; returns its mediaId.
     */
    async uploadSignature(drawing: SignatureDrawing): Promise<string> {
      const res = await sendUpload(`${base}/upload/signature`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json', ...uploadDeviceIdHeader() },
        body: JSON.stringify(compactDrawing(drawing)),
      });
      const { mediaId } = await handleResponse<UploadResponse>(res);
      return mediaId;
    },

    /**
     * Ask whether an uploaded document photo can be read (a face on the printed
     * photo, a barcode that decodes, the whole document in the frame), so the applicant can retake it before
     * submitting. Resolves null on any failure and after `timeoutMs`: the check
     * is a courtesy and must never hold the flow up. The server reads the whole
     * document with a vision model, which takes up to about 9 s, so the wait is
     * 15 s: a shorter one would drop most answers on the floor (2026-12-01).
     */
    async checkDocumentCapture(
      body: DocumentCaptureCheckRequest,
      // 20 s since 2026-12-01: a late whole read let a passport from another
      // country through a 15 s wait. Usually answered from the zone in ~4 s.
      timeoutMs = 20000,
    ): Promise<DocumentCaptureCheckResponse | null> {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await request<DocumentCaptureCheckResponse>('/document-capture/check', {
          method: 'POST',
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    },

    /**
     * Whether the face comparison can read the selfie just uploaded. Null on any
     * failure or after `timeoutMs`: like the document check, it must never hold
     * the flow up.
     */
    async checkSelfieCapture(
      body: SelfieCaptureCheckRequest,
      timeoutMs = 8000,
    ): Promise<SelfieCaptureCheckResponse | null> {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await request<SelfieCaptureCheckResponse>('/selfie-capture/check', {
          method: 'POST',
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    },

    /**
     * Whether this session must ask for biometric consent before its first
     * face capture (lib/biometric-consent.ts). The raw answer: the caller reads
     * it defensively and treats any failure as "do not ask".
     */
    async biometricConsentCheck(body: BiometricConsentCheckRequest, signal?: AbortSignal): Promise<unknown> {
      return request<unknown>('/biometric-consent/check', {
        method: 'POST',
        body: JSON.stringify(body),
        ...(signal ? { signal } : {}),
      });
    },

    /** Record that the person agreed to the consent text they were shown. */
    async biometricConsentAgree(body: BiometricConsentAgreeRequest): Promise<unknown> {
      return request<unknown>('/biometric-consent/agree', { method: 'POST', body: JSON.stringify(body) });
    },

    async verify(body: VerifyRequest): Promise<VerifyResponse> {
      return request<VerifyResponse>('/verify', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },

    // ── Contact verification (email/phone OTP) ──────────────────────────────

    /** Send an OTP to an email address or phone number. */
    async contactSend(body: {
      channel: 'email' | 'phone';
      destination: string;
      /** ISO-2 default country for national phone formats (the flow's country). */
      country?: string;
      /** Phone delivery channel preference (default sms). */
      via?: 'sms' | 'whatsapp';
      /** Org-configured code length (server clamps 4–8). */
      codeLength?: number;
      /** Org-configured attempt budget (server clamps 1–5). */
      maxAttempts?: number;
      /** The attempt, so the server reads these settings from its pinned workflow. */
      sessionId?: string;
      /** The WhatsApp opt-in the person gave on the phone step (phone only). */
      consent?: { whatsappOptIn: { noticeId: string; locale: string; shownAt: string; fallbackShown: boolean } };
    }): Promise<{ challengeId: string; expiresAt: string; deliveryChannel: string; codeLength?: number }> {
      return request('/contact/send', { method: 'POST', body: JSON.stringify(body) });
    },

    /** Check the typed code — returns the single-use proof token for /verify. */
    async contactCheck(body: {
      challengeId: string;
      code: string;
      /**
       * The attempt this belongs to. A component bills when its check COMPLETES,
       * which is here — the server confirms the id is the caller's own before any
       * money moves, and falls back to charging at submit without it.
       */
      sessionId?: string;
      /** What the flow is verifying, for the price lookup. */
      country?: string;
    }): Promise<{ verified: boolean; token: string }> {
      return request('/contact/check', { method: 'POST', body: JSON.stringify(body) });
    },
    ...createContactEngineApi(base, headers, handleResponse),

    // ── Maximum liveness attempts (lib/liveness-attempts.ts) ───────────────

    /**
     * Report one failed liveness check, so a workflow's `maxLivenessAttempts`
     * can decline the attempt at the limit. Call once per failure and never
     * retry. At the limit the server answers 409 `session_declined` (reason
     * `liveness_attempts_exceeded`), thrown as a {@link VerificationApiError}
     * exactly like the contact calls (lib/session-declined.ts reads it).
     */
    async livenessFailed(body: {
      /** The flow's session, when it has one (the server reads its workflow's limit). */
      sessionId?: string;
      /** The flow's ISO-2 country, for the liveness price at the limit. */
      country?: string;
    }): Promise<LivenessFailedResult> {
      const raw = await request<unknown>('/liveness/failed', { method: 'POST', body: JSON.stringify(body) });
      return livenessFailedResult(raw);
    },

    /**
     * The head directions Core picked for one liveness attempt, or null when it
     * could not say (an older Core, or no answer): the SDK then picks its own.
     * Ask once per attempt; a retry asks again.
     */
    /** The gestures Core picked for one liveness attempt: head directions or classic. */
    async livenessDirections(plan: PlanRequest): Promise<DirectionPlan | null> {
      try {
        const raw = await request<unknown>('/liveness/directions', {
          method: 'POST',
          body: JSON.stringify({
            ...(plan.set === 'none' ? {} : { count: plan.count }),
            set: plan.set,
            ...(plan.set === 'classic' && plan.pool && plan.pool.length > 0 ? { pool: plan.pool } : {}),
            ...(plan.flash != null ? { flash: plan.flash } : {}),
          }),
        });
        return parseDirectionPlan(raw, plan);
      } catch {
        return null;
      }
    },

    /** Whether the email has a saved address this flow could take. */
    async addressBookLookup(email: string, presence: boolean): Promise<{ recognised: boolean }> {
      return request('/address-book/lookup', { method: 'POST', body: JSON.stringify({ email, presence }) });
    },

    /** Send a code to the email the person signs in to Toden with. */
    async addressBookCode(email: string): Promise<{ challengeId: string; expiresInMinutes: number }> {
      return request('/address-book/code', { method: 'POST', body: JSON.stringify({ email }) });
    },

    /** Check the code: the person's saved addresses (street and area only) and
     *  a one-time grant the submission spends. */
    async addressBookAddresses(challengeId: string, code: string): Promise<{
      grant: string;
      expiresAt: string;
      addresses: SavedAddress[];
    }> {
      return request('/address-book/addresses', { method: 'POST', body: JSON.stringify({ challengeId, code }) });
    },

    // Minimal, publishable-safe status (no PII). The full result lives behind a
    // secret-key-only endpoint and must be fetched from your backend.
    async status(verificationId: string): Promise<VerificationStatusResponse> {
      return request<VerificationStatusResponse>(`/status/${verificationId}`);
    },

    async config(): Promise<SdkConfigResponse> {
      return request<SdkConfigResponse>('/config');
    },

    /**
     * Forward address search for the address step's search box. Explicit
     * submit only — never call per keystroke (the server's map source forbids
     * autocomplete). 404 when the platform has no geocoder configured.
     */
    async addressSearch(query: string, country?: string | null): Promise<{ results: AddressSearchHit[] }> {
      const params = new URLSearchParams({ q: query });
      if (country) params.set('country', country);
      return request<{ results: AddressSearchHit[] }>(`/address/search?${params}`);
    },

    /** The street line for a pin ("11 Adebayo Street"), for the summary card
     *  after Use-my-location or a drag. Display only. */
    async addressReverse(lat: number, lng: number): Promise<AddressReverseResult> {
      return request<AddressReverseResult>(
        `/address/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`,
      );
    },

    /**
     * The exact framed Street View image for the review thumbnail, fetched
     * through the server (which holds the key) — the embedded-mount fallback
     * for what hosted pages render client-side. Null on any failure: the
     * review page simply shows no thumbnail, never an error.
     */
    /**
     * The pinned location as a PICTURE, for the review card.
     *
     * A confirmation screen wants a photograph of the place, not a second
     * instrument: a live map there invites a drag that goes nowhere. Returned
     * as a Blob because a browser <img> cannot send an Authorization header;
     * hosted pages holding a browser key build the URL themselves instead.
     */
    async addressStaticMap(view: {
      lat: number;
      lng: number;
      zoom?: number;
      width?: number;
      height?: number;
    }): Promise<Blob | null> {
      try {
        const params = new URLSearchParams({
          lat: String(view.lat),
          lng: String(view.lng),
          zoom: String(view.zoom ?? 16),
          width: String(Math.round(view.width ?? 640)),
          height: String(Math.round(view.height ?? 360)),
        });
        const res = await fetch(`${base}/address/static-map?${params}`, { headers });
        return res.ok ? await res.blob() : null;
      } catch {
        return null;
      }
    },

    async addressStreetViewPreview(frame: {
      panoId: string;
      heading: number;
      pitch: number;
      fov: number;
    }): Promise<Blob | null> {
      try {
        const params = new URLSearchParams({
          panoId: frame.panoId,
          heading: String(frame.heading),
          pitch: String(frame.pitch),
          fov: String(frame.fov),
        });
        const res = await fetch(`${base}/address/street-view-preview?${params}`, { headers });
        return res.ok ? await res.blob() : null;
      } catch {
        return null;
      }
    },

    /** Places-backed as-you-type suggestions (debounce client-side; one
     *  session token per typing session — it is the billing unit). */
    async addressAutocomplete(
      query: string,
      session: string,
      country?: string | null,
      near?: { lat: number; lng: number } | null,
    ): Promise<{ suggestions: PlaceSuggestion[] }> {
      const params = new URLSearchParams({ q: query, session });
      if (country) params.set('country', country);
      // The device fix — a ranking bias so nearby streets come first.
      if (near) {
        params.set('lat', String(near.lat));
        params.set('lng', String(near.lng));
      }
      return request<{ suggestions: PlaceSuggestion[] }>(`/address/autocomplete?${params}`);
    },

    /** Resolve a picked suggestion to coordinates + structured pieces. */
    async addressPlace(placeId: string, session: string): Promise<{ place: ResolvedPlace }> {
      const params = new URLSearchParams({ session });
      return request<{ place: ResolvedPlace }>(`/address/place/${encodeURIComponent(placeId)}?${params}`);
    },

    /**
     * Resolve a published Workflow (dashboard-built configuration + decisioning template).
     * 404s when the flow is unknown to this key's org/environment or not
     * published.
     */
    async workflow(workflowId: string): Promise<WorkflowResolutionResponse> {
      return request<WorkflowResolutionResponse>(`/workflows/${encodeURIComponent(workflowId)}`);
    },

    // ── Device handoff (continue-on-phone) ──────────────────────────────────

    /** Desktop: mint a handoff session from a PII-free config snapshot. */
    /**
     * `parentSessionId` ties the phone's session to the attempt that minted it.
     * It describes the relationship only: the server keeps it out of the
     * stored snapshot.
     */
    async createHandoffSession(
      snapshot: HandoffSessionSnapshot,
      parentSessionId?: string,
    ): Promise<CreateHandoffSessionResponse> {
      return request<CreateHandoffSessionResponse>('/session', {
        method: 'POST',
        body: JSON.stringify(parentSessionId ? { ...snapshot, parentSessionId } : snapshot),
      });
    },

    /** Desktop: poll a handoff session's lifecycle status. */
    async getHandoffSession(sessionId: string): Promise<HandoffSessionStatusResponse> {
      return request<HandoffSessionStatusResponse>(`/session/${sessionId}`);
    },

    /**
     * Desktop: give the handoff back before verifying here instead.
     *
     * Minting the QR moves the flow's one-verification budget to the phone's
     * session. Walking away from the gate without returning it leaves this
     * device holding a session that no longer owns the budget, and the next
     * upload is refused with "this verification was continued on another
     * device" - several steps later, with nothing to connect it to the QR.
     */
    async cancelHandoffSession(sessionId: string): Promise<{ cancelled: boolean }> {
      return request<{ cancelled: boolean }>(`/session/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      });
    },

    /**
     * Phone: the capture steps the computer asked for are done; give the flow
     * back with the progress made here. 409 `hand_back_refused` means the
     * verification stays on this phone and finishes here.
     */
    async handBackSession(sessionId: string, progress: unknown): Promise<{ handedBack: boolean }> {
      return request<{ handedBack: boolean }>(`/session/${encodeURIComponent(sessionId)}/hand-back`, {
        method: 'POST',
        body: JSON.stringify({ progress }),
      });
    },

    /** Phone: bootstrap the hosted flow from the session token (public route). */
    async bootstrapHandoff(token: string): Promise<HandoffBootstrapResponse> {
      return request<HandoffBootstrapResponse>(`/session/by-token/${token}/bootstrap`);
    },

    /** A finished session, for the applicant returning to their own link. */
    async completedSession(token: string): Promise<CompletedSessionSummary> {
      return request<CompletedSessionSummary>(`/session/by-token/${token}/summary`);
    },

    /** The same summary for EMBEDDED mounts, which hold a sessionId and an API
     *  key but never the `hs_` token. Same body as `completedSession`, so a
     *  hosted and an embedded success screen cannot tell different stories
     *  about one application. */
    async sessionSummary(sessionId: string): Promise<CompletedSessionSummary> {
      return request<CompletedSessionSummary>(`/session/${sessionId}/summary`);
    },
  };
}

export type VerificationApi = ReturnType<typeof createVerificationApi>;
