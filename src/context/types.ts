import type { VerificationStep, AnyIdType, AnyCountry, QuestionnaireAnswerValue, PoaDocumentType } from '../types/config';
import type { ApiStatus, VerificationError } from '../types/verification';
import type { SelfieScene } from '../lib/selfie-review';
import type { AddressBookReuse, AddressBookSaveChoice } from '../lib/address-book';
import type { ApplicantRole, BusinessDocumentKey, KeyPersonRole } from '../types/business';
import type { RegisterGapField } from '../lib/business-register-gap';

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export interface VerificationUserData {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
}

export interface BusinessDetails {
  /** Chosen registry country; null until picked (single-country flows resolve at submit). */
  country: string | null;
  /** Chosen verification product; null until picked (single-product flows resolve at submit). */
  product: string | null;
  registrationNumber: string;
  registrationName: string;
  /** Optional contact email for key-people (owner) verification invites. */
  contactEmail: string;
  // Company profile (collectCompanyInfo — default on): all optional inputs.
  address: string;
  email: string;
  phone: string;
  website: string;
  /** Registry facts the applicant states; submitted as their own answer. */
  dateOfIncorporation: string;
  taxId: string;
  vatNumber: string;
  companyType: string;
  natureOfBusiness: string;
  /** Registry region (ISO 3166-2) for the countries whose register is split. */
  subdivisionCode?: string;
  /** "My state or region isn't listed" was chosen: the company is typed in
   *  and the submission says so instead of a region (lib/business-region.ts). */
  regionNotListed?: boolean;
  /** Non-production only: the canned outcome to return instead of a lookup. */
  sandboxOutcome?: 'verified' | 'not_found';
}

/**
 * The registry check run when the applicant confirms their company.
 *
 * `skipped` is a normal outcome, not a failure: the organisation could not be
 * charged, so the flow carries on and the check happens at submission instead.
 * The applicant is never shown a dead end over an account they cannot top up.
 *
 * `register_gap` is a "not found" the server lets continue: the applicant types
 * the company's details in instead (lib/business-register-gap.ts). `manual`
 * is the applicant's own choice to type the company in: nothing is asked of
 * the register until submission. Mirrors the RN SDK's BusinessCheckState.
 */
export interface BusinessCheckState {
  status:
    | 'idle'
    | 'checking'
    | 'found'
    | 'not_found'
    | 'register_gap'
    | 'manual'
    | 'skipped'
    | 'unavailable'
    | 'limit_reached';
  /** What the register holds, when it answered. */
  company: {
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
  } | null;
  /** The officers on file — what makes the key-people question a confirmation. */
  keyPeople: RegistryOfficer[];
  /**
   * The register has not sent the shareholders yet, so `keyPeople` has no
   * owners. The server adds them to the application when they arrive; the
   * key-people step says so (lib/ownership-pending.ts). Absent means false.
   */
  ownershipPending?: boolean;
  /** Which company was checked, so a changed number re-runs it. */
  checkedNumber: string | null;
  /**
   * Which form fields the REGISTER filled, as opposed to the applicant.
   *
   * Kept so that changing which company this is can clear exactly those and
   * nothing else. Without it, switching company left the previous register's
   * address and email sitting in the form under the new company's name - and
   * because the prefill only writes into empty fields, those leftovers also
   * blocked the new register's real values from ever landing.
   */
  prefilled: (keyof BusinessDetails)[];
  /**
   * The company details the server asked the applicant to type in when the
   * register could not find the company (`register_gap`). While set, the
   * details screen shows and requires each of them. Absent means none.
   */
  registerGapRequiredFields?: RegisterGapField[] | null;
}

/** One officer as the register names them - the key-people prefill's input. */
export interface RegistryOfficer {
  name: string | null;
  designation: string | null;
  /** Everything else the register said about them (older servers omit these). */
  roles?: string[] | null;
  ownershipPct?: number | null;
  email?: string | null;
  isCorporate?: boolean | null;
  registrationNumber?: string | null;
}

/** One row on the business-key-people step. Inputs kept as strings for
 *  controlled fields; the submit payload builder parses/filters them. */
export interface KeyPersonEntry {
  name: string;
  /**
   * The headline role — derived from `roles` by precedence (mirrors the
   * server's role/roles pair). Kept because the one-role surfaces (await
   * list, applicant self-pick, the card's meta line) read it.
   */
  role: KeyPersonRole;
  /**
   * Every hat this person wears. One human is a director AND a 30% owner,
   * and the register files them that way; the sectioned step lets the
   * applicant say the same (quick-add grants an existing person another
   * role). Never empty; `role` is always its strongest member.
   */
  roles: KeyPersonRole[];
  /** Their own words for the position ("CFO, Board Member"). Display only. */
  title: string;
  email: string;
  /** ISO-2 country of the person (drives their verification link's country). */
  country: string;
  /** Ownership percentage as typed (optional; validated 0–100 when present). */
  ownershipPct: string;
  /**
   * This shareholder is a company, not a person.
   *
   * A company can never be a beneficial owner, so it is screened as an entity
   * and is never asked to verify an identity it does not have. Saying so here
   * is what stops the flow sending a document-and-selfie link to a limited
   * company and then waiting for it.
   */
  isCorporate: boolean;
  /** A corporate shareholder's own registration number, as typed. */
  registrationNumber: string;
  /**
   * The people who own a corporate shareholder, as the applicant knows them.
   *
   * The only route to the humans above a parent no register can be asked about:
   * a foreign holding company, an offshore vehicle. Declared and corroborated
   * by nothing, and recorded as exactly that.
   */
  owners: KeyPersonOwnerEntry[];
  /**
   * The company documents that put this person in the list (mediaIds), and
   * the row as it was when added, so removing the documents removes the
   * person unless the applicant changed them (lib/document-people-sources.ts).
   * Absent on rows the applicant or the register added. Never sent.
   */
  sourceDocuments?: string[];
  documentSnapshot?: string;
  /** Its documents were removed after the applicant changed it: asked to check it. */
  documentRemoved?: boolean;
}

/** One declared owner of a corporate key person. */
export interface KeyPersonOwnerEntry {
  name: string;
  /** Their share OF THE COMPANY above, as typed. The server multiplies it down. */
  ownershipPct: string;
  email: string;
  country: string;
}

/** One uploaded slot on the business-documents step. */
export interface BusinessDocumentUpload {
  /** The group's first document while the server has not yet recognised it. */
  type: BusinessDocumentKey;
  mediaId: string;
  fileName: string;
  /** The group it was uploaded for; the server recognises which document it is. */
  group?: string;
  /** Size in bytes, for the uploaded card (absent on a restored session). */
  size?: number;
}

/** The KYB APPLICATION extras collected beyond the registration details. */
export interface BusinessApplicationState {
  keyPeople: KeyPersonEntry[];
  documents: BusinessDocumentUpload[];
  applicantRole: ApplicantRole | null;
  applicantName: string;
  /**
   * The applicant picked THEMSELVES from the entered key people (index into
   * `keyPeople`). Null = they're someone else / nothing picked. The flagged
   * entry is merged server-side with the applicant row — one person, one KYC,
   * one screening, no duplicate invite.
   */
  applicantKeyPersonIndex: number | null;
  /**
   * The applicant attests that no natural person qualifies as a UBO (public
   * share structures, complex trusts, nominee arrangements) - the FATF
   * fallback. An attestation the server records and the org can branch on,
   * never a verdict; the registry lookup still says what it says.
   */
  uboUnidentifiable: boolean;
  /**
   * The people each uploaded company document names, by mediaId, read as the
   * document was uploaded (POST /business/documents/people). The key-people
   * step merges them in once each (documentPeopleApplied), so the applicant
   * confirms them and adds their emails rather than typing them out.
   */
  documentPeople?: Record<string, RegistryOfficer[]>;
  /** Documents whose people are already in `keyPeople`: never merged twice. */
  documentPeopleApplied?: string[];
  /** Documents still being read for their people. */
  documentPeopleReading?: string[];
}

export interface MediaIds {
  documentFront?: string;
  documentBack?: string;
  selfie?: string;
  documentFrontVideo?: string;
  documentBackVideo?: string;
  livenessVideo?: string;
  proofOfAddress?: string;
  addressPhoto?: string;
}

export interface VerificationState {
  currentStep: VerificationStep;
  /** The last step change was Back from an ID's own screen onto the ID list
   *  (`SET_STEP` with `back`), so a list of one steps on back past itself
   *  instead of picking that ID again (IdTypeStep). */
  arrivedBack?: boolean;
  /**
   * The step this flow OPENS on: 'consent', or the first real step when the
   * workflow switched the consent screen off. Published by VerificationModal from the
   * built step order (the one place that knows it), read by the progress
   * saver so a consent-less flow is not written as "started" on mount.
   */
  openingStep: VerificationStep;
  /**
   * A returning capture phone's lock (lib/phone-capture.ts): the step it was
   * scanned for and the steps after it, the only ones it moves on to. Published by
   * VerificationModal from the built step order. Absent everywhere else.
   */
  phoneStepLock?: import('../lib/phone-capture').PhoneStepLock | null;
  status: ApiStatus;
  isOpen: boolean;

  /**
   * The resumable session this attempt belongs to, from `session.start`. Not a
   * credential — auth is still the API key — just the id the finished
   * verification links back to. Null on hosted mounts (which authenticate AS a
   * session already) and in preview.
   */
  sessionId: string | null;
  /**
   * Set when the server refused this session as CANCELLED by the organisation
   * (lib/session-cancelled.ts). Terminal for this run: the modal swaps to the
   * cancelled screen and nothing else is saved or submitted. `message` is the
   * server's own sentence, null for the catalogue default.
   */
  sessionCancelled: { message: string | null } | null;
  /**
   * Set when the server refused this session as DECLINED (a contact code ran
   * out of attempts on a step with `declineOnLastAttempt`; lib/session-declined.ts).
   * Terminal for this run, exactly like `sessionCancelled`: the modal swaps to
   * the declined screen and nothing else is saved or submitted.
   */
  sessionDeclined: import('../lib/session-declined').SessionDeclined | null;
  /**
   * Set when the server refused this run as a REPEAT: the person is already
   * verified, or still being checked, on this workflow (lib/repeat-refusal.ts).
   * Terminal like `sessionDeclined`: the modal swaps to its own screen.
   */
  sessionRepeat: import('../lib/repeat-refusal').RepeatRefusal | null;
  /**
   * A KYB application whose business half already committed, resumed before
   * the applicant's own verification went through (lib/resumed-application.ts).
   * The submitting screen replays the business submission under its original
   * request id instead of sending a new one the server would refuse.
   */
  resumedApplication: import('../lib/resumed-application').ResumedApplication | null;

  // Step 1b – country selection (multi-region flows; null = use config default)
  selectedCountry: AnyCountry | null;
  /** True while the declared country is a GUESS (geo/locale default, or the
   *  pin's reverse-geocoded place) — an explicit pick clears it, and only a
   *  guess may be silently replaced by a better one. */
  countryAutoPicked: boolean;
  /**
   * Set when the capture check found a document from another country and the
   * applicant went to choose a country themselves rather than switching in one
   * tap (2026-12-01). Picking exactly this country keeps the ID type and the
   * photos, so they land back on the review; picking anything else drops the
   * photos, which are of a document from somewhere else. Only ever set when
   * that ID type is offered in this country.
   */
  countrySwitchHint: { country: AnyCountry; idType: AnyIdType } | null;
  /**
   * The holder's nationality where the document names one other than its own
   * country (a residence card), from the server's capture check (ISO-2). The
   * liveness voice speaks that accent rather than the issuer's (kyc-core
   * docs/VOICE_GUIDANCE.md, "Who speaks", 2026-12-08). Personal data: never
   * logged, never sent anywhere; cleared with the document.
   */
  holderNationality: string | null;

  // Step 2 – ID type selection
  selectedIdType: AnyIdType | null;

  /** Multi-ID flows: which slot is being walked (0-based; == count when all
   *  committed and the run has moved on to liveness/submission). */
  multiIdSlotIndex: number;
  /**
   * Evidence committed per finished slot, in pick order.
   *
   * The submission's `idChecks` are built from this — by an explicit whitelist,
   * because the preview images below must never reach the wire (nor the session
   * progress blob). They are kept only so going BACK to an earlier ID restores
   * what was captured instead of forcing a pointless retake.
   */
  multiIdSlots: Array<{
    idType: string;
    idNumber?: string;
    documentFront?: string;
    documentBack?: string;
    /** Local previews — restored on back, never sent anywhere. */
    documentFrontImage?: string | null;
    documentBackImage?: string | null;
    /** Each check's OWN document recording, uploaded with the submission.
   *  Local blobs — stripped from every payload by multiIdWireSlots. */
    documentFrontVideoBlob?: Blob | null;
    documentBackVideoBlob?: Blob | null;
  }>;
  /**
   * Multi-ID: the IDs committed AFTER the one reopened by Go back from a
   * refused photo (REOPEN_MULTI_ID_SLOT), in order. They stay committed while
   * the reopened ID is retaken, and its commit puts them back behind it, so
   * the run returns to the step after the IDs with every ID in place. Dropped
   * if the reopened ID is changed or the applicant steps back past it: a
   * different pick can change what the later IDs may be. In memory only.
   */
  multiIdHeldSlots: VerificationState['multiIdSlots'];
  /**
   * Multi-ID: what a later check held when the applicant stepped back out of
   * it, by its place in the run, so walking forward to it again finds the
   * same ID with its number and photos still there (user, 2026-12-02: the
   * BVN was empty again after Back to consent and forward). Put back only
   * when that check picks the same ID; dropped when it is committed or the
   * country changes. In memory only.
   */
  multiIdDrafts?: Record<number, VerificationState['multiIdSlots'][number]>;

  // Step 3 – Document capture (base64 previews for display only)
  documentFrontImage: string | null;
  documentBackImage: string | null;

  // Media IDs returned by the server after each upload
  mediaIds: MediaIds;

  // Step 3b – ID input (number-only IDs)
  idNumber: string;
  userData: VerificationUserData;

  // Step 4 – Liveness / selfie
  selfieImage: string | null;
  /** The camera frame that selfie was cut from, which the full-screen review
   *  shows. Null when unknown. In memory only, like the image; never uploaded. */
  selfieScene: SelfieScene | null;
  /**
   * The selfie upload's progress report, written by LivenessStep. The
   * biometric scopes hand over before the upload lands (the review is off),
   * so the submitted step waits on THIS rather than on the step's own state.
   * See lib/selfie-upload-wait.ts.
   */
  selfieUpload: import('../lib/selfie-upload-wait').SelfieUploadState;

  // Video blobs captured during document and liveness steps
  documentFrontVideoBlob: Blob | null;
  documentBackVideoBlob: Blob | null;
  livenessVideoBlob: Blob | null;

  // Step 2b — business (KYB) workflow details (replaces id-type/capture steps)
  business: BusinessDetails;
  /** Step 2b — the paid registry check at company selection. */
  businessCheck: BusinessCheckState;

  // Steps 2c/2d/2e — KYB application extras (key people, documents, applicant)
  businessApplication: BusinessApplicationState;

  /**
   * Supporting documents the person uploaded — artefacts the org holds on
   * file, not the identity evidence this verification is decided on. Each
   * entry is `{ type, mediaId }` on the wire; `fileName` is display only and
   * is dropped from session progress like every other preview artefact.
   */
  supportingDocuments: Array<{ type: string; mediaId: string; fileName?: string; method?: 'drawn' | 'uploaded' }>;

  // Steps 1b/1c — contact verification (email/phone OTP). The proof tokens are
  // single-use server mints submitted with /verify; destinations are kept for
  // display ("Verified a***@gmail.com").
  contact: {
    emailToken: string | null;
    emailAddress: string | null;
    phoneToken: string | null;
    phoneNumber: string | null;
    // Channels whose proof the SERVER refused at submit (422
    // contact_verification_required). Proofs are single-use and expire ~30
    // minutes after the OTP check, but they ride session progress and are
    // restored on resume — so a resumed attempt can carry a dead proof while
    // the step still shows "verified". This list is what routes the person
    // back to re-verify instead of a Try Again that resubmits the same dead
    // token forever; SET_CONTACT_PROOF clears its channel.
    expired: Array<'email' | 'phone'>;
  };

  // Step 4b — extra-info questionnaire answers, keyed by question key
  questionnaireAnswers: Record<string, QuestionnaireAnswerValue>;

  // The bank account step's entry (lib/bank-account.ts); null until named, or
  // when an optional step was skipped. Saved with session progress and
  // restored validate-and-drop (lib/bank-account-resume.ts).
  bankAccount: import('../lib/bank-account').BankAccountEntry | null;

  // Step 4c — proof of address (mediaId lives in mediaIds.proofOfAddress)
  poaDocumentType: PoaDocumentType | null;
  poaFileName: string | null;
  /** The country the proof of address is from, picked on that step. Not the
   *  ID's country (`selectedCountry`): people live outside the country that
   *  issued their ID. Null until picked; the address scope uses
   *  `selectedCountry`, its declaration, instead. */
  poaCountry: string | null;

  // Step 4d — Address Intelligence (smart-address capture). The photo's
  // mediaId lives in mediaIds.addressPhoto; the pin + directions + the
  // one-shot device fix (attestPresence) live here and ride the verify body.
  address: {
    lat: number;
    lng: number;
    accuracy: number | null;
    directions: string;
    propertyName: string;
    propertyNumber: string;
    /** A street the applicant TYPED. Prefilled from the map's answer in the
     *  edit-details sheet; stored only once the applicant edits it, so an
     *  untouched prefill is never submitted as their claim. */
    street?: string;
    /** The rest of the OkHi-style edit-details form (user decision
     *  2026-08-31): unit, plus area/region corrections. All applicant claims,
     *  stored only when typed; the server never feeds them into
     *  corroboration. */
    unit?: string;
    neighbourhood?: string;
    city?: string;
    state?: string;
    postcode?: string;
    /** The pin's human-readable line ("11 Adebayo Street, Calabar") — from the
     *  search pick or a reverse geocode. Shown in the flow AND sent with the
     *  submission as the applicant-confirmed line: the server prefers it for
     *  the composed address over its own reverse geocode, whose OSM coverage
     *  drops whole streets in our markets. */
    label?: string;
    /** Where the label was PICKED for (a search selection's own coordinates).
     *  Presence means the label is human-confirmed: it survives pin nudges
     *  within the keep radius instead of being re-derived on every drag.
     *  Absent = the label came from a reverse geocode. Never on the wire. */
    pickedAt?: { lat: number; lng: number };
    /** The applicant explicitly chose to KEEP the picked label after moving
     *  the pin. Reset when the pin crosses the credibility radius, so the
     *  question is asked again exactly once out there. Never on the wire. */
    labelKept?: boolean;
    /** The label broken down (street/area/city/state/postcode) — what the
     *  details sheet shows as structured rows. Display only, like label. */
    parts?: {
      street?: string | null;
      area?: string | null;
      city?: string | null;
      state?: string | null;
      postcode?: string | null;
      /** ISO-2 of the pin's own place, from the reverse geocode. */
      country?: string | null;
    };
    /** Street View entrance frame — coordinates only; the server fetches the
     *  image with its own key. */
    streetView?: { panoId: string; heading: number; pitch: number; fov: number };
    deviceLat?: number;
    deviceLng?: number;
    deviceAccuracy?: number;
    capturedAt?: string;
    /** "Save this address to my Toden address book" (review step, unticked
     *  by default). Rides the submission as address.book. */
    book?: AddressBookSaveChoice;
  } | null;
  /** A saved address picked from the person's Toden address book instead of
   *  capturing one. Replaces `address` on the submission. Never saved to
   *  session progress: the grant behind it is a short-lived credential. */
  addressBookReuse: AddressBookReuse | null;
  /** The server refused the picked saved address (spent or expired); the
   *  offer comes back over the address step and says so. */
  addressBookReuseRefused: boolean;
  /** The person closed the saved address offer: it stays closed. */
  addressBookOfferClosed: boolean;
  /** Local preview (object URL) of the uploaded entrance photo, so the review
   *  step can show it on the map. Display artefact — never serialised. */
  addressPhotoPreview: string | null;
  /** The presence "how it works" primer was acknowledged this session. */
  addressIntroSeen: boolean;
  /** Dev/sandbox only: the pinned address RESULT outcome (the business
   *  flow's sandboxOutcome, for the address check). Null = the server's
   *  default (attested with a location fix, else corroborated). Rides
   *  metadata.sandboxOutcome at submit; production ignores it. */
  addressSandboxOutcome:
    | 'address_attested'
    | 'address_corroborated'
    | 'address_collected'
    | 'address_mismatch'
    | null;
  /** Sandbox and Development only: the result a tester picked on the opening
   *  step (lib/test-result.ts). Null = Real result. Saved with the progress
   *  and sent as `testOutcome` at submit; Core never honours it in Production. */
  testOutcome: import('../lib/test-result').TestOutcome | null;
  /** The tester has answered the Test result sheet this session (Real result
   *  included), so Continue on the opening step no longer asks. Saved with
   *  the progress, so a resumed session with a pick is not asked again. */
  testOutcomeChosen: boolean;

  // Step 5 – Submission result
  verificationId: string | null;
  /**
   * Last technical error (submission failures). Carries the typed `code` so the
   * consumer's `onError` receives a `VerificationError`, not a bare string. Capture-step
   * errors (camera permission, upload-after-retries) report to `onError`
   * directly and do not set this — they have their own inline UI.
   */
  error: VerificationError | null;
}

// ---------------------------------------------------------------------------
// Actions (discriminated union)
// ---------------------------------------------------------------------------

export type VerificationAction =
  | { type: 'OPEN_MODAL' }
  | { type: 'SET_SESSION_ID'; payload: string }
  | { type: 'SET_SESSION_CANCELLED'; payload: { message: string | null } }
  | { type: 'SET_SESSION_DECLINED'; payload: import('../lib/session-declined').SessionDeclined }
  | { type: 'SET_SESSION_REPEAT'; payload: import('../lib/repeat-refusal').RepeatRefusal }
  | { type: 'SET_RESUMED_APPLICATION'; payload: import('../lib/resumed-application').ResumedApplication | null }
  | {
      type: 'RESTORE_PROGRESS';
      payload: {
        step?: string;
        mediaIds?: Record<string, string>;
        data?: Record<string, unknown>;
      };
      /**
       * What this flow runs, for the parts of a snapshot that only restore
       * while the flow still asks for them: the saved bank account restores
       * only while this step is on and offers its country. Absent means no
       * bank account step, so none is restored.
       */
      flow?: { bankAccount?: import('../lib/bank-account').WorkflowBankAccountConfig; business?: boolean };
      /**
       * The step to open on whatever the progress says: a capture phone's step
       * (lib/phone-capture.ts), which no missing earlier evidence may move.
       */
      openOn?: VerificationStep;
    }
  | { type: 'SET_PHONE_STEP_LOCK'; payload: import('../lib/phone-capture').PhoneStepLock | null }
  | { type: 'CLOSE_MODAL' }
  | { type: 'SET_STEP'; payload: VerificationStep; back?: boolean }
  | { type: 'SET_OPENING_STEP'; payload: VerificationStep }
  | { type: 'SET_COUNTRY'; payload: AnyCountry }
  | { type: 'SET_COUNTRY_AUTO'; payload: AnyCountry }
  // The capture check said the document is from another country the flow
  // offers, with the same ID type: switch to it keeping the ID type, the photos
  // and their uploads, since the server reuses its reading of them.
  | { type: 'SWITCH_DOCUMENT_COUNTRY'; payload: AnyCountry }
  // Remember the document's own country while the applicant chooses one (see
  // `countrySwitchHint`); null forgets it.
  | { type: 'SET_COUNTRY_SWITCH_HINT'; payload: { country: AnyCountry; idType: AnyIdType } | null }
  // The holder's nationality from the latest capture check (null when it named none).
  | { type: 'SET_HOLDER_NATIONALITY'; payload: string | null }
  | { type: 'SELECT_ID_TYPE'; payload: AnyIdType }
  // Multi-ID: commit the current slot's evidence (ID type + number/documents)
  // and move to nextStep — the next slot's picker, or liveness after the last.
  | { type: 'COMMIT_MULTI_ID_SLOT'; payload: { nextStep: VerificationStep } }
  // Multi-ID: step BACK into the last committed slot — pops it and restores its
  // evidence, so the applicant can change an ID they already did.
  | { type: 'UNCOMMIT_MULTI_ID_SLOT'; payload: { step: VerificationStep } }
  // Multi-ID: Go back after a refusal that named one ID's photo. That ID is
  // pulled back into the capture with `side` cleared (null: both kept), the
  // IDs before it stay committed and the ones after it are held
  // (multiIdHeldSlots) until it is committed again.
  | {
      type: 'REOPEN_MULTI_ID_SLOT';
      payload: { index: number; side: 'front' | 'back' | null; step: VerificationStep };
    }
  | { type: 'SET_ID_NUMBER'; payload: string }
  | { type: 'SET_USER_DATA'; payload: Partial<VerificationUserData> }
  // Business (KYB) details
  | { type: 'SET_BUSINESS_DETAILS'; payload: Partial<BusinessDetails> }
  | { type: 'SET_BUSINESS_CHECK'; payload: Partial<BusinessCheckState> }
  // KYB application extras (key people / documents / applicant role+name)
  | { type: 'SET_BUSINESS_APPLICATION'; payload: Partial<BusinessApplicationState> }
  | { type: 'DOCUMENT_PEOPLE_READING'; payload: { mediaId: string } }
  | { type: 'DOCUMENT_PEOPLE_READ'; payload: { mediaId: string; people: RegistryOfficer[] | null } }
  | { type: 'SET_SUPPORTING_DOCUMENTS'; payload: VerificationState['supportingDocuments'] }
  // Document capture
  | { type: 'SET_DOCUMENT_FRONT'; payload: string }
  | { type: 'SET_DOCUMENT_BACK'; payload: string }
  // A restored side's photo, fetched back by its upload id (hooks/useRestoredDocumentSides.ts):
  // kept only while that side still holds this upload and has no photo.
  | { type: 'RESTORE_DOCUMENT_PREVIEW'; payload: { mediaId: string; image: string } }
  | { type: 'CLEAR_DOCUMENT_FRONT' }
  | { type: 'CLEAR_DOCUMENT_BACK' }
  | { type: 'CLEAR_DOCUMENT_ALL' }
  // Media IDs (set after each upload completes)
  | { type: 'SET_MEDIA_ID'; payload: { mediaType: keyof MediaIds; mediaId: string | undefined } }
  | { type: 'CLEAR_MEDIA_IDS' }
  // Selfie
  | { type: 'SET_SELFIE_IMAGE'; payload: string; scene?: SelfieScene | null }
  | { type: 'CLEAR_SELFIE_IMAGE' }
  | { type: 'SET_SELFIE_UPLOAD'; payload: import('../lib/selfie-upload-wait').SelfieUploadState }
  // Video blobs
  | { type: 'SET_DOCUMENT_FRONT_VIDEO'; payload: Blob }
  | { type: 'SET_DOCUMENT_BACK_VIDEO'; payload: Blob }
  // A new capture of the side began: its earlier recording (held or uploaded) is not this capture's.
  | { type: 'CLEAR_DOCUMENT_VIDEO'; payload: 'front' | 'back' }
  | { type: 'SET_LIVENESS_VIDEO'; payload: Blob }
  | { type: 'CLEAR_LIVENESS_VIDEO' }
  // Contact verification (email/phone OTP proof)
  | { type: 'SET_CONTACT_PROOF'; payload: { channel: 'email' | 'phone'; token: string; destination: string } }
  // The server refused these channels' proofs at submit (stale/claimed) — drop
  // the tokens and flag the channels so their steps re-verify then resubmit.
  | { type: 'CLEAR_CONTACT_PROOFS'; payload: { channels: Array<'email' | 'phone'> } }
  // Questionnaire
  | { type: 'SET_QUESTIONNAIRE_ANSWER'; payload: { key: string; value: QuestionnaireAnswerValue | undefined } }
  // Bank account step
  | { type: 'SET_BANK_ACCOUNT'; payload: import('../lib/bank-account').BankAccountEntry | null }
  // Proof of Address
  | { type: 'SET_POA_DOCUMENT'; payload: { documentType?: PoaDocumentType | null; fileName: string } }
  | { type: 'SET_POA_COUNTRY'; payload: string }
  | { type: 'CLEAR_POA_DOCUMENT' }
  | { type: 'SET_ADDRESS'; payload: NonNullable<VerificationState['address']> }
  | { type: 'SET_ADDRESS_PHOTO_PREVIEW'; payload: string | null }
  | { type: 'SET_ADDRESS_INTRO_SEEN' }
  | { type: 'SET_ADDRESS_SANDBOX_OUTCOME'; payload: VerificationState['addressSandboxOutcome'] }
  | { type: 'SET_TEST_OUTCOME'; payload: VerificationState['testOutcome'] }
  | { type: 'SET_ADDRESS_BOOK_SAVE'; payload: AddressBookSaveChoice }
  | { type: 'SET_ADDRESS_BOOK_REUSE'; payload: AddressBookReuse | null }
  | { type: 'ADDRESS_BOOK_REUSE_REFUSED' }
  | { type: 'CLOSE_ADDRESS_BOOK_OFFER' }
  | { type: 'REOPEN_ADDRESS_BOOK_OFFER' }
  | { type: 'CLEAR_ADDRESS' }
  // Submission
  | { type: 'SUBMIT_VERIFICATION' }
  | { type: 'SUBMISSION_SUCCESS'; payload: string }
  | { type: 'SET_ERROR'; payload: VerificationError }
  | { type: 'CLEAR_ERROR' }
  | { type: 'RETRY' }
  | { type: 'RESET' };
