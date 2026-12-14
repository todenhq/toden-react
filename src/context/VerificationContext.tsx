'use client';

import React, { createContext, useContext, useReducer, useMemo, useEffect, type ReactNode } from 'react';
import { recordStep } from '../lib/step-log';
import { normalizeRestoredKeyPeople } from '../lib/key-person-normalize';
import { documentPeopleReducer } from '../lib/document-people';
import { withoutUnrecordedSelfie } from '../lib/liveness-resume';
import { leavesLockBackwards, sameStepLock } from '../lib/phone-capture';
import { bankAccountResumeStep, restoredBankAccount } from '../lib/bank-account-resume';
import { restoredBusinessCheck } from '../lib/business-check-resume';
import { restoredPoa } from '../lib/poa-resume';
import { restoredTestOutcome } from '../lib/test-result';
import { primeDeviceHints } from '../utils/device-metadata';
import type { VerificationState, VerificationAction } from './types';
import { IDLE_SELFIE_UPLOAD } from '../lib/selfie-upload-wait';

// ---------------------------------------------------------------------------
// Initial state
// ---------------------------------------------------------------------------

type MultiIdSlotState = VerificationState['multiIdSlots'][number];

/** The working capture with no ID document: both sides' photos, recordings and
 *  upload ids cleared. The selfie, Proof of Address and address photo belong to
 *  the run, not to an ID, and are kept. */
function withoutDocument(state: VerificationState): Partial<VerificationState> {
  return {
    documentFrontImage: null,
    documentBackImage: null,
    documentFrontVideoBlob: null,
    documentBackVideoBlob: null,
    mediaIds: {
      ...state.mediaIds,
      documentFront: undefined,
      documentBack: undefined,
      documentFrontVideo: undefined,
      documentBackVideo: undefined,
    },
  };
}

/** The working capture with one side's photo, recording and upload ids cleared. */
function withoutSide(state: VerificationState, side: 'front' | 'back'): Partial<VerificationState> {
  return side === 'front'
    ? {
        documentFrontImage: null,
        documentFrontVideoBlob: null,
        mediaIds: { ...state.mediaIds, documentFront: undefined, documentFrontVideo: undefined },
      }
    : {
        documentBackImage: null,
        documentBackVideoBlob: null,
        mediaIds: { ...state.mediaIds, documentBack: undefined, documentBackVideo: undefined },
      };
}

/** A committed ID pulled back into the working capture, with what it captured:
 *  changing or retaking an ID must not mean re-photographing a document that is
 *  still perfectly good. Exactly its documents, so nothing of another ID stays. */
function reopenedSlot(state: VerificationState, slot: MultiIdSlotState): Partial<VerificationState> {
  return {
    status: 'idle',
    error: null,
    selectedIdType: slot.idType,
    idNumber: slot.idNumber ?? '',
    documentFrontImage: slot.documentFrontImage ?? null,
    documentBackImage: slot.documentBackImage ?? null,
    documentFrontVideoBlob: slot.documentFrontVideoBlob ?? null,
    documentBackVideoBlob: slot.documentBackVideoBlob ?? null,
    mediaIds: {
      ...state.mediaIds,
      documentFront: slot.documentFront,
      documentBack: slot.documentBack,
      documentFrontVideo: undefined,
      documentBackVideo: undefined,
    },
  };
}

/** The check being walked, as a slot: what a commit stores, and what a draft keeps. */
function workingSlot(state: VerificationState): MultiIdSlotState {
  return {
    idType: state.selectedIdType ?? '',
    idNumber: state.idNumber.trim() || undefined,
    documentFront: state.mediaIds.documentFront,
    documentBack: state.mediaIds.documentBack,
    documentFrontImage: state.documentFrontImage,
    documentBackImage: state.documentBackImage,
    documentFrontVideoBlob: state.documentFrontVideoBlob,
    documentBackVideoBlob: state.documentBackVideoBlob,
  };
}

/** The drafts without the one at `index` (its check was committed). */
function draftsWithout(state: VerificationState, index: number): VerificationState['multiIdDrafts'] {
  if (!state.multiIdDrafts?.[index]) return state.multiIdDrafts;
  const { [index]: _committed, ...rest } = state.multiIdDrafts;
  return rest;
}

/** Any part of a multi-ID run walked: a committed ID, one held behind a
 *  reopened slot, or a slot index past the first. */
function hasMultiIdProgress(state: VerificationState): boolean {
  return state.multiIdSlots.length > 0 || state.multiIdHeldSlots.length > 0 || state.multiIdSlotIndex > 0;
}

export const initialVerificationState: VerificationState = {
  currentStep: 'consent',
  openingStep: 'consent',
  status: 'idle',
  isOpen: false,
  sessionId: null,
  sessionCancelled: null,
  sessionDeclined: null,
  sessionRepeat: null,
  resumedApplication: null,
  selectedCountry: null,
  countryAutoPicked: false,
  countrySwitchHint: null,
  holderNationality: null,
  selectedIdType: null,
  multiIdSlotIndex: 0,
  multiIdSlots: [],
  multiIdHeldSlots: [],
  documentFrontImage: null,
  documentBackImage: null,
  mediaIds: {},
  idNumber: '',
  userData: { firstName: '', lastName: '', dateOfBirth: '' },
  business: { country: null, product: null, registrationNumber: '', registrationName: '', contactEmail: '', address: '', email: '', phone: '', website: '', dateOfIncorporation: '', taxId: '', vatNumber: '', companyType: '', natureOfBusiness: '' },
  businessCheck: { status: 'idle', company: null, keyPeople: [], checkedNumber: null, prefilled: [], registerGapRequiredFields: null },
  businessApplication: { keyPeople: [], documents: [], applicantRole: null, applicantName: '', applicantKeyPersonIndex: null, uboUnidentifiable: false },
  supportingDocuments: [],
  selfieImage: null,
  selfieScene: null,
  selfieUpload: IDLE_SELFIE_UPLOAD,
  addressPhotoPreview: null,
  addressSandboxOutcome: null,
  testOutcome: null,
  testOutcomeChosen: false,
  addressIntroSeen: false,
  documentFrontVideoBlob: null,
  documentBackVideoBlob: null,
  livenessVideoBlob: null,
  contact: { emailToken: null, emailAddress: null, phoneToken: null, phoneNumber: null, expired: [] },
  questionnaireAnswers: {},
  bankAccount: null,
  poaDocumentType: null,
  poaFileName: null,
  poaCountry: null,
  address: null,
  addressBookReuse: null,
  addressBookReuseRefused: false,
  addressBookOfferClosed: false,
  verificationId: null,
  error: null,
};

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

/** Whether the run already ended on a server refusal: the first end wins, so a
 *  later one never rewords the screen under the applicant. */
function ended(state: VerificationState): boolean {
  return state.sessionCancelled !== null || state.sessionDeclined !== null || state.sessionRepeat !== null;
}

/**
 * The reducer, with a returning capture phone held on its step
 * (lib/phone-capture.ts): any move but on to a later step, whatever the action,
 * is refused and marks the lock as backed out, which gives the flow back.
 */
export function verificationReducer(state: VerificationState, action: VerificationAction): VerificationState {
  const next = flowReducer(state, action);
  const lock = state.phoneStepLock;
  if (!lock || next === state || !leavesLockBackwards(lock, state.currentStep, next.currentStep)) return next;
  return { ...state, phoneStepLock: { ...lock, backedOut: true } };
}

function flowReducer(state: VerificationState, action: VerificationAction): VerificationState {
  switch (action.type) {
    case 'OPEN_MODAL':
      return { ...state, isOpen: true };

    case 'SET_SESSION_ID':
      return { ...state, sessionId: action.payload };

    // Idempotent: the first message wins, so a later refusal cannot reword the
    // screen under the applicant.
    // The first end wins too: a session refused as declined is not later
    // reworded as cancelled, nor the reverse, and a refused repeat likewise.
    case 'SET_SESSION_CANCELLED':
      return ended(state) ? state : { ...state, sessionCancelled: action.payload };

    case 'SET_SESSION_DECLINED':
      return ended(state) ? state : { ...state, sessionDeclined: action.payload };

    case 'SET_SESSION_REPEAT':
      return ended(state) ? state : { ...state, sessionRepeat: action.payload };

    case 'SET_RESUMED_APPLICATION':
      return { ...state, resumedApplication: action.payload };

    // Rehydrate a resumed attempt. Merged field-by-field rather than spread
    // wholesale: the payload crosses the network, and blindly assigning it could
    // overwrite control state (isOpen, status) with whatever came back.
    // Previews and video blobs are absent by design — a slot with a mediaId
    // counts as captured even though its thumbnail is gone.
    case 'RESTORE_PROGRESS': {
      // A selfie whose liveness recording did not survive is taken again
      // (lib/liveness-resume.ts).
      const { step, mediaIds } = withoutUnrecordedSelfie({
        step: action.payload.step,
        mediaIds: action.payload.mediaIds as Record<string, unknown> | undefined,
      }) as { step: typeof action.payload.step; mediaIds: typeof action.payload.mediaIds };
      const { data } = action.payload;
      const d = (data ?? {}) as Partial<VerificationState>;
      // The bank account restores only while this flow's step still offers
      // its country and it still passes the step's checks; one that cannot
      // sends a person past the step back to it (lib/bank-account-resume.ts).
      const savedBank = (data as { bankAccount?: unknown } | undefined)?.bankAccount;
      const bankAccount = restoredBankAccount(savedBank, action.flow?.bankAccount);
      // A register gap or a company typed in by choice, which the details
      // screen and the submission depend on (lib/business-check-resume.ts).
      const businessCheck = restoredBusinessCheck((data as { businessCheck?: unknown } | undefined)?.businessCheck);
      // The tester's result pick (lib/test-result.ts) survives a resume.
      const savedTest = data as { testOutcome?: unknown; testOutcomeChosen?: unknown } | undefined;
      const testOutcome = restoredTestOutcome(savedTest?.testOutcome);
      const testOutcomeChosen = testOutcome !== null || savedTest?.testOutcomeChosen === true;
      const resumeStep = bankAccountResumeStep(step, {
        saved: savedBank,
        restored: bankAccount,
        block: action.flow?.bankAccount,
        business: action.flow?.business === true,
      });
      return {
        ...state,
        // A capture phone opens on its own step, whatever earlier evidence the
        // progress lacks (lib/phone-capture.ts).
        ...(action.openOn
          ? { currentStep: action.openOn }
          : resumeStep
            ? { currentStep: resumeStep as VerificationState['currentStep'] }
            : {}),
        ...(bankAccount ? { bankAccount } : {}),
        // The proof of address's kind and country, beside its upload
        // (lib/poa-resume.ts): a phone's hand-back or a reload keeps them.
        ...restoredPoa((data as { proofOfAddress?: unknown } | undefined)?.proofOfAddress),
        ...(testOutcome ? { testOutcome } : {}),
        ...(testOutcomeChosen ? { testOutcomeChosen } : {}),
        ...(mediaIds ? { mediaIds: { ...state.mediaIds, ...mediaIds } } : {}),
        ...(d.selectedCountry ? { selectedCountry: d.selectedCountry } : {}),
        ...(d.selectedIdType ? { selectedIdType: d.selectedIdType } : {}),
        ...(typeof d.multiIdSlotIndex === 'number' && d.multiIdSlotIndex > 0
          ? { multiIdSlotIndex: d.multiIdSlotIndex }
          : {}),
        ...(Array.isArray(d.multiIdSlots) && d.multiIdSlots.length > 0
          ? { multiIdSlots: d.multiIdSlots }
          : {}),
        ...(typeof d.idNumber === 'string' ? { idNumber: d.idNumber } : {}),
        ...(d.userData ? { userData: { ...state.userData, ...d.userData } } : {}),
        ...(d.business ? { business: { ...state.business, ...d.business } } : {}),
        ...(businessCheck
          ? { businessCheck: { ...initialVerificationState.businessCheck, ...businessCheck } }
          : {}),
        // Restored uploads carry no preview file, so the slot renders in its
        // plain uploaded state. Validate-and-drop: a snapshot written by an
        // older build must degrade to restoring less, never to breaking.
        ...(Array.isArray(d.supportingDocuments)
          ? {
              supportingDocuments: d.supportingDocuments.filter(
                (doc): doc is { type: string; mediaId: string; method?: 'drawn' | 'uploaded' } =>
                  !!doc &&
                  typeof doc === 'object' &&
                  typeof (doc as { type?: unknown }).type === 'string' &&
                  typeof (doc as { mediaId?: unknown }).mediaId === 'string',
              ),
            }
          : {}),
        ...(d.businessApplication
          ? {
              businessApplication: {
                ...state.businessApplication,
                ...d.businessApplication,
                // The snapshot was written by WHATEVER build saved it, and the
                // row shape has grown over time — so EVERY field is coerced
                // back to its declared type (not just the late arrivals; a
                // partial backfill left `.trim()` crashing on rows missing
                // `name`/`email`/`ownershipPct`). Degrade to restoring less,
                // never to breaking the flow.
                // A read in flight when the session was saved never answers
                // this page: no spinner for it.
                documentPeopleReading: [],
                ...(d.businessApplication.keyPeople
                  ? {
                      keyPeople:
                        normalizeRestoredKeyPeople(d.businessApplication.keyPeople) ??
                        state.businessApplication.keyPeople,
                    }
                  : {}),
              },
            }
          : {}),
        ...(d.contact ? { contact: { ...state.contact, ...d.contact } } : {}),
        // Address pin: coerce every field back to its declared type (the
        // snapshot may be from an older build). Degrade to no restore.
        ...(d.address &&
        typeof (d.address as { lat?: unknown }).lat === 'number' &&
        typeof (d.address as { lng?: unknown }).lng === 'number'
          ? {
              address: {
                lat: (d.address as { lat: number }).lat,
                lng: (d.address as { lng: number }).lng,
                accuracy:
                  typeof (d.address as { accuracy?: unknown }).accuracy === 'number'
                    ? ((d.address as { accuracy: number }).accuracy)
                    : null,
                directions:
                  typeof (d.address as { directions?: unknown }).directions === 'string'
                    ? ((d.address as { directions: string }).directions)
                    : '',
                propertyName:
                  typeof (d.address as { propertyName?: unknown }).propertyName === 'string'
                    ? ((d.address as { propertyName: string }).propertyName)
                    : '',
                propertyNumber:
                  typeof (d.address as { propertyNumber?: unknown }).propertyNumber === 'string'
                    ? ((d.address as { propertyNumber: string }).propertyNumber)
                    : '',
                // The resolved line + its breakdown survive a refresh too —
                // dropping them here is why a reload showed raw coordinates
                // where the picked address had been.
                ...(typeof (d.address as { label?: unknown }).label === 'string'
                  ? { label: (d.address as { label: string }).label }
                  : {}),
                ...(() => {
                  const pa = (d.address as { pickedAt?: Record<string, unknown> }).pickedAt;
                  return pa && typeof pa.lat === 'number' && typeof pa.lng === 'number'
                    ? { pickedAt: { lat: pa.lat, lng: pa.lng } }
                    : {};
                })(),
                ...((d.address as { labelKept?: unknown }).labelKept === true
                  ? { labelKept: true }
                  : {}),
                ...(typeof (d.address as { street?: unknown }).street === 'string'
                  ? { street: (d.address as { street: string }).street }
                  : {}),
                // The edit-details claims survive a refresh like every other
                // typed field.
                ...(() => {
                  const out: Record<string, string> = {};
                  for (const key of ['unit', 'neighbourhood', 'city', 'state', 'postcode'] as const) {
                    const v = (d.address as Record<string, unknown>)[key];
                    if (typeof v === 'string' && v.trim()) out[key] = v;
                  }
                  return out;
                })(),
                ...(() => {
                  const parts = (d.address as { parts?: Record<string, unknown> }).parts;
                  if (!parts || typeof parts !== 'object') return {};
                  const t = (v: unknown) => (typeof v === 'string' ? v : null);
                  return {
                    parts: {
                      street: t(parts.street),
                      area: t(parts.area),
                      city: t(parts.city),
                      state: t(parts.state),
                      postcode: t(parts.postcode),
                    },
                  };
                })(),
                ...(() => {
                  const sv = (d.address as { streetView?: Record<string, unknown> }).streetView;
                  return sv &&
                    typeof sv.panoId === 'string' &&
                    typeof sv.heading === 'number' &&
                    typeof sv.pitch === 'number' &&
                    typeof sv.fov === 'number'
                    ? { streetView: { panoId: sv.panoId, heading: sv.heading, pitch: sv.pitch, fov: sv.fov } }
                    : {};
                })(),
              },
            }
          : {}),
        ...(d.questionnaireAnswers
          ? { questionnaireAnswers: { ...state.questionnaireAnswers, ...d.questionnaireAnswers } }
          : {}),
      };
    }

    case 'CLOSE_MODAL':
      return { ...initialVerificationState };

    case 'SET_STEP':
      return { ...state, currentStep: action.payload, error: null, arrivedBack: action.back === true };

    case 'SET_PHONE_STEP_LOCK':
      return sameStepLock(state.phoneStepLock, action.payload)
        ? state
        : { ...state, phoneStepLock: action.payload && { ...action.payload, backedOut: state.phoneStepLock?.backedOut } };

    case 'SET_OPENING_STEP':
      return state.openingStep === action.payload ? state : { ...state, openingStep: action.payload };

    case 'SET_COUNTRY':
    case 'SET_COUNTRY_AUTO': {
      // Switching country invalidates any prior ID-type choice (ID types are
      // country-specific) — INCLUDING a multi-ID run already part-walked. Those
      // committed slots hold the previous country's IDs, which its registers
      // cannot verify, so the run restarts rather than carrying them over.
      const changed = state.selectedCountry !== action.payload;
      // After a document from another country, the photos are held only for
      // the country the document names, with the ID type they were taken as.
      // Any other pick, the original country again included, drops them.
      const hint = state.countrySwitchHint;
      const resumes = !!hint && changed && hint.country === action.payload && hint.idType === state.selectedIdType;
      return {
        ...state,
        selectedCountry: action.payload,
        countryAutoPicked: action.type === 'SET_COUNTRY_AUTO',
        countrySwitchHint: null,
        // Read off a document of the country picked before; the next capture
        // check says again.
        holderNationality: null,
        selectedIdType: changed && !resumes ? null : state.selectedIdType,
        ...(hint && !resumes ? withoutDocument(state) : {}),
        // Held IDs (a reopened first slot) count too: the next country may
        // not run multi-ID at all, and must not inherit half a run.
        ...(changed && hasMultiIdProgress(state)
          ? { multiIdSlots: [], multiIdHeldSlots: [], multiIdSlotIndex: 0, multiIdDrafts: {}, idNumber: '' }
          : {}),
      };
    }

    // The document's own country, switched to from the capture check. Unlike
    // SET_COUNTRY it keeps the ID type, the photos, their recordings and their
    // uploads: the same document is now from the selected country, and the
    // server reuses the reading it already made. Never offered in a multi-ID
    // run, whose committed slots belong to the old country, so one is refused.
    // The holder's nationality stays: it is read off this same document.
    case 'SWITCH_DOCUMENT_COUNTRY':
      if (hasMultiIdProgress(state)) return state;
      return { ...state, selectedCountry: action.payload, countryAutoPicked: false, countrySwitchHint: null };

    case 'SET_COUNTRY_SWITCH_HINT':
      return { ...state, countrySwitchHint: action.payload };

    case 'SET_HOLDER_NATIONALITY':
      return state.holderNationality === action.payload ? state : { ...state, holderNationality: action.payload };

    // Another ID's photos, recordings and number are not this one's. A new
    // capture replaces a side before it uploads, but a number-only ID uploads
    // nothing, so picked in place of a photographed one it was committed (and
    // submitted) with that document; and a document ID picked after a
    // number-only one carried its number. The same ID picked again keeps them.
    // Photos still held for a country switch that did not happen (see
    // `countrySwitchHint`) are of a document from another country, so picking
    // an ID without that switch drops them, the same ID included.
    case 'SELECT_ID_TYPE': {
      if (state.selectedIdType === action.payload) {
        return state.countrySwitchHint
          ? { ...state, ...withoutDocument(state), countrySwitchHint: null, holderNationality: null }
          : state;
      }
      const picked = {
        ...state,
        selectedIdType: action.payload,
        ...withoutDocument(state),
        idNumber: '',
        countrySwitchHint: null,
        // Another document's holder; its own capture check says again.
        holderNationality: null,
        // A different ID for a reopened slot can change what the IDs after
        // it may be, so they are walked again.
        multiIdHeldSlots: [],
      };
      // A later check walked before, the same ID picked again: what it held
      // comes back (its number, its photos).
      const draft = state.multiIdDrafts?.[state.multiIdSlotIndex];
      return draft?.idType === action.payload ? { ...picked, ...reopenedSlot(picked, draft) } : picked;
    }

    // Multi-ID: commit the current slot's evidence and move on — to the next
    // slot's picker, or to liveness after the last. The run-level state
    // (selfie, contact proofs, questionnaire) is untouched: it belongs to the
    // ONE submission built at the end from these committed slots.
    case 'COMMIT_MULTI_ID_SLOT':
      return {
        ...state,
        // A reopened ID goes back in front of the IDs held behind it.
        multiIdSlots: [
          ...state.multiIdSlots,
          {
            idType: state.selectedIdType ?? '',
            idNumber: state.idNumber.trim() || undefined,
            documentFront: state.mediaIds.documentFront,
            documentBack: state.mediaIds.documentBack,
            // Kept for the back journey only — stripped from every payload.
            documentFrontImage: state.documentFrontImage,
            documentBackImage: state.documentBackImage,
            // Each check records its OWN document capture. The blobs are
            // carried here and uploaded with the submission, exactly like a
            // single-ID run: clearing them at commit (as this used to) meant a
            // multi-ID run recorded the capture and then threw it away.
            documentFrontVideoBlob: state.documentFrontVideoBlob,
            documentBackVideoBlob: state.documentBackVideoBlob,
          },
          ...state.multiIdHeldSlots,
        ],
        multiIdHeldSlots: [],
        multiIdSlotIndex: state.multiIdSlotIndex + 1 + state.multiIdHeldSlots.length,
        multiIdDrafts: draftsWithout(state, state.multiIdSlotIndex),
        currentStep: action.payload.nextStep,
        selectedIdType: null,
        idNumber: '',
        documentFrontImage: null,
        documentBackImage: null,
        documentFrontVideoBlob: null,
        documentBackVideoBlob: null,
        mediaIds: {
          ...state.mediaIds,
          documentFront: undefined,
          documentBack: undefined,
          documentFrontVideo: undefined,
          documentBackVideo: undefined,
        },
      };

    // Multi-ID: back INTO the previous verification — pop it and restore what
    // was captured, so changing an earlier ID does not mean re-doing work that
    // is still perfectly good.
    // Stepping back past a reopened ID walks the IDs after it again, so the
    // held ones are dropped.
    case 'UNCOMMIT_MULTI_ID_SLOT': {
      const last = state.multiIdSlots[state.multiIdSlots.length - 1];
      if (!last) return state;
      return {
        ...state,
        // The check being left keeps what it held, for when it is reached again.
        ...(state.selectedIdType
          ? { multiIdDrafts: { ...state.multiIdDrafts, [state.multiIdSlotIndex]: workingSlot(state) } }
          : {}),
        ...reopenedSlot(state, last),
        multiIdSlots: state.multiIdSlots.slice(0, -1),
        multiIdHeldSlots: [],
        multiIdSlotIndex: Math.max(state.multiIdSlots.length - 1, 0),
        currentStep: action.payload.step,
      };
    }

    // Multi-ID: Go back after a refusal that named THIS ID's photo. Only the
    // refused side is cleared, so the capture opens on its camera for that
    // side; the IDs after it are held, committed, until it is committed again.
    case 'REOPEN_MULTI_ID_SLOT': {
      const { index, side, step } = action.payload;
      const slot = state.multiIdSlots[index];
      if (!slot) return state;
      const reopened = { ...state, ...reopenedSlot(state, slot) };
      return {
        ...reopened,
        ...(side === 'front' ? withoutSide(reopened, 'front') : {}),
        ...(side === 'back' ? withoutSide(reopened, 'back') : {}),
        multiIdSlots: state.multiIdSlots.slice(0, index),
        multiIdHeldSlots: state.multiIdSlots.slice(index + 1),
        multiIdSlotIndex: index,
        currentStep: step,
      };
    }

    case 'SET_ID_NUMBER':
      return { ...state, idNumber: action.payload };

    case 'SET_USER_DATA':
      return { ...state, userData: { ...state.userData, ...action.payload } };

    case 'SET_BUSINESS_DETAILS':
      return { ...state, business: { ...state.business, ...action.payload } };

    case 'SET_BUSINESS_CHECK':
      return { ...state, businessCheck: { ...state.businessCheck, ...action.payload } };

    case 'SET_SUPPORTING_DOCUMENTS':
      return { ...state, supportingDocuments: action.payload };
    case 'SET_BUSINESS_APPLICATION':
      return { ...state, businessApplication: { ...state.businessApplication, ...action.payload } };
    case 'DOCUMENT_PEOPLE_READING':
    case 'DOCUMENT_PEOPLE_READ':
      return { ...state, businessApplication: documentPeopleReducer(state.businessApplication, action) };

    // ── Document capture ────────────────────────────────────────────────────

    case 'SET_DOCUMENT_FRONT':
      return { ...state, documentFrontImage: action.payload };

    case 'SET_DOCUMENT_BACK':
      return { ...state, documentBackImage: action.payload };

    case 'RESTORE_DOCUMENT_PREVIEW': {
      // Late by nature: a retake or another ID since it was asked for wins.
      const { mediaId, image } = action.payload;
      if (state.mediaIds.documentFront === mediaId && !state.documentFrontImage) return { ...state, documentFrontImage: image };
      if (state.mediaIds.documentBack === mediaId && !state.documentBackImage) return { ...state, documentBackImage: image };
      return state;
    }

    case 'CLEAR_DOCUMENT_FRONT':
      return {
        ...state,
        documentFrontImage: null,
        documentFrontVideoBlob: null,
        mediaIds: { ...state.mediaIds, documentFront: undefined, documentFrontVideo: undefined },
      };

    case 'CLEAR_DOCUMENT_BACK':
      return {
        ...state,
        documentBackImage: null,
        documentBackVideoBlob: null,
        mediaIds: { ...state.mediaIds, documentBack: undefined, documentBackVideo: undefined },
      };

    case 'CLEAR_DOCUMENT_ALL':
      return {
        ...state,
        documentFrontImage: null,
        documentBackImage: null,
        documentFrontVideoBlob: null,
        documentBackVideoBlob: null,
        mediaIds: {
          ...state.mediaIds,
          documentFront: undefined,
          documentBack: undefined,
          documentFrontVideo: undefined,
          documentBackVideo: undefined,
        },
        idNumber: '',
      };

    // ── Media IDs ───────────────────────────────────────────────────────────

    case 'SET_MEDIA_ID':
      return {
        ...state,
        mediaIds: { ...state.mediaIds, [action.payload.mediaType]: action.payload.mediaId },
      };

    case 'CLEAR_MEDIA_IDS':
      return { ...state, mediaIds: {} };

    // ── Selfie / liveness ───────────────────────────────────────────────────

    case 'SET_ADDRESS_PHOTO_PREVIEW':
      return { ...state, addressPhotoPreview: action.payload };

    case 'SET_ADDRESS_INTRO_SEEN':
      return { ...state, addressIntroSeen: true };

    case 'SET_SELFIE_IMAGE':
      return { ...state, selfieImage: action.payload, selfieScene: action.scene ?? null };

    case 'CLEAR_SELFIE_IMAGE':
      return {
        ...state,
        selfieImage: null,
        selfieScene: null,
        selfieUpload: IDLE_SELFIE_UPLOAD,
        mediaIds: { ...state.mediaIds, selfie: undefined },
      };

    // The upload's progress report (see lib/selfie-upload-wait.ts).
    case 'SET_SELFIE_UPLOAD':
      return { ...state, selfieUpload: action.payload };

    // ── Video blobs ─────────────────────────────────────────────────────────

    case 'SET_DOCUMENT_FRONT_VIDEO':
      return { ...state, documentFrontVideoBlob: action.payload };

    case 'SET_DOCUMENT_BACK_VIDEO':
      return { ...state, documentBackVideoBlob: action.payload };

    // A side's recording belongs to one capture of it (lib/document-recordings.ts).
    case 'CLEAR_DOCUMENT_VIDEO':
      return action.payload === 'back'
        ? {
            ...state,
            documentBackVideoBlob: null,
            mediaIds: { ...state.mediaIds, documentBackVideo: undefined },
          }
        : {
            ...state,
            documentFrontVideoBlob: null,
            mediaIds: { ...state.mediaIds, documentFrontVideo: undefined },
          };

    case 'SET_LIVENESS_VIDEO':
      return { ...state, livenessVideoBlob: action.payload };

    case 'CLEAR_LIVENESS_VIDEO':
      return { ...state, livenessVideoBlob: null };

    // ── Contact verification ────────────────────────────────────────────────

    case 'SET_CONTACT_PROOF': {
      // Verified proofs survive RETRY on purpose — the user shouldn't have to
      // re-OTP after a failed submission (the server proof stays valid ~30 min).
      // A fresh proof also clears its channel's "server refused this" flag.
      const expired = (Array.isArray(state.contact.expired) ? state.contact.expired : []).filter(
        (c) => c !== action.payload.channel,
      );
      return action.payload.channel === 'email'
        ? {
            ...state,
            contact: { ...state.contact, emailToken: action.payload.token, emailAddress: action.payload.destination, expired },
          }
        : {
            ...state,
            contact: { ...state.contact, phoneToken: action.payload.token, phoneNumber: action.payload.destination, expired },
          };
    }

    case 'CLEAR_CONTACT_PROOFS':
      // The server refused these proofs at submit (single-use tokens expire
      // ~30 min after the OTP check, and session restore can resurrect a dead
      // one). Drop the tokens, keep the destinations (re-verification prefills
      // them), and flag the channels so their steps explain and resubmit.
      return {
        ...state,
        contact: {
          ...state.contact,
          ...(action.payload.channels.includes('email') ? { emailToken: null } : {}),
          ...(action.payload.channels.includes('phone') ? { phoneToken: null } : {}),
          expired: action.payload.channels,
        },
      };

    // ── Questionnaire ───────────────────────────────────────────────────────

    case 'SET_QUESTIONNAIRE_ANSWER': {
      const next = { ...state.questionnaireAnswers };
      if (action.payload.value === undefined) delete next[action.payload.key];
      else next[action.payload.key] = action.payload.value;
      return { ...state, questionnaireAnswers: next };
    }

    // ── Bank account ────────────────────────────────────────────────────────

    case 'SET_BANK_ACCOUNT':
      return { ...state, bankAccount: action.payload };

    // ── Proof of Address ────────────────────────────────────────────────────

    case 'SET_POA_DOCUMENT':
      return {
        ...state,
        poaDocumentType: action.payload.documentType ?? null,
        poaFileName: action.payload.fileName,
      };

    case 'SET_POA_COUNTRY':
      return state.poaCountry === action.payload ? state : { ...state, poaCountry: action.payload };

    case 'SET_ADDRESS':
      return { ...state, address: action.payload };
    case 'SET_ADDRESS_SANDBOX_OUTCOME':
      return { ...state, addressSandboxOutcome: action.payload };
    case 'SET_TEST_OUTCOME':
      return { ...state, testOutcome: action.payload, testOutcomeChosen: true };
    case 'SET_ADDRESS_BOOK_SAVE':
      return state.address ? { ...state, address: { ...state.address, book: action.payload } } : state;
    case 'SET_ADDRESS_BOOK_REUSE':
      return { ...state, addressBookReuse: action.payload, addressBookReuseRefused: false };
    case 'ADDRESS_BOOK_REUSE_REFUSED':
      // The offer comes back over the address step, saying why.
      return {
        ...state,
        addressBookReuse: null,
        addressBookReuseRefused: true,
        addressBookOfferClosed: false,
        currentStep: 'address-collection',
      };
    case 'CLOSE_ADDRESS_BOOK_OFFER':
      return { ...state, addressBookOfferClosed: true, addressBookReuseRefused: false };
    case 'REOPEN_ADDRESS_BOOK_OFFER':
      return { ...state, addressBookReuse: null, addressBookOfferClosed: false, addressBookReuseRefused: false };
    case 'CLEAR_ADDRESS':
      return {
        ...state,
        address: null,
        mediaIds: { ...state.mediaIds, addressPhoto: undefined },
        addressPhotoPreview: null,
        addressSandboxOutcome: null,
      };
    case 'CLEAR_POA_DOCUMENT':
      return {
        ...state,
        poaDocumentType: null,
        poaFileName: null,
        mediaIds: { ...state.mediaIds, proofOfAddress: undefined },
      };

    // ── Submission ──────────────────────────────────────────────────────────

    case 'SUBMIT_VERIFICATION':
      return { ...state, currentStep: 'submitted', status: 'loading', error: null };

    case 'SUBMISSION_SUCCESS':
      return { ...state, status: 'success', verificationId: action.payload };

    case 'SET_ERROR':
      return { ...state, status: 'error', error: action.payload };

    case 'CLEAR_ERROR':
      return { ...state, status: 'idle', error: null };

    case 'RETRY':
      return {
        ...state,
        currentStep: 'id-type',
        status: 'idle',
        selectedIdType: null,
        holderNationality: null,
        idNumber: '',
        documentFrontImage: null,
        documentBackImage: null,
        documentFrontVideoBlob: null,
        documentBackVideoBlob: null,
        livenessVideoBlob: null,
        mediaIds: {},
        selfieImage: null,
        selfieScene: null,
        selfieUpload: IDLE_SELFIE_UPLOAD,
        addressPhotoPreview: null,
  addressSandboxOutcome: null,
        verificationId: null,
        error: null,
      };

    case 'RESET':
      // A cancellation is the server's answer about this attempt; reopening the
      // modal cannot undo it, only an admin's uncancel can. A decline is NOT
      // kept: it ends that session only, and a new start gets a fresh one
      // (the server refuses the old session itself, so a reopened hosted link
      // is declined again by the server).
      return {
        ...initialVerificationState,
        sessionCancelled: state.sessionCancelled,
      };
  }
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

interface VerificationContextValue {
  state: VerificationState;
  dispatch: React.Dispatch<VerificationAction>;
}

const VerificationContext = createContext<VerificationContextValue | null>(null);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function VerificationProvider({
  children,
  initialStep,
  initialDeclined,
  initialRestore,
}: {
  children: ReactNode;
  /**
   * Where the flow starts. Only the rehydrated hosted screen sets it, to open
   * ON the terminal step: dispatching it after mount would paint the consent
   * screen (and a "step 1 of N" progress bar) for a frame first.
   */
  initialStep?: VerificationState['currentStep'];
  /**
   * Open already declined: the hosted page reopening a session the server
   * declined paints the flow's own declined screen first, in the modal,
   * rather than a frame of the first step.
   */
  initialDeclined?: import('../lib/session-declined').SessionDeclined;
  /**
   * Progress restored before the first paint: a capture phone opens ON the
   * step it was scanned for (lib/phone-capture.ts), with the ID it restored
   * already picked, so the step order it is built against is right from the
   * first render and no screen before it is ever shown.
   */
  initialRestore?: Extract<VerificationAction, { type: 'RESTORE_PROGRESS' }>;
}) {
  const [state, dispatch] = useReducer(verificationReducer, initialVerificationState, (base) => {
    const seeded = {
      ...base,
      ...(initialStep ? { currentStep: initialStep } : {}),
      ...(initialDeclined ? { sessionDeclined: initialDeclined } : {}),
    };
    return initialRestore ? verificationReducer(seeded, initialRestore) : seeded;
  });

  // Step journey log — records every step the user reaches, at the ONE seam
  // every mount variant shares (embedded modal, config-driven, hosted page —
  // all dispatch OPEN_MODAL). recordStep collapses consecutive duplicates.
  // Reset lives at the modal-open handlers; a hosted page is a fresh module.
  useEffect(() => {
    // The slot the applicant is on, so the server can tell "next ID" from
    // "went back" (see step-log.ts).
    if (state.isOpen) {
      // Only once a slot has actually been committed: on an ordinary run the
      // field would be a constant 1 on every entry, which is noise.
      const slot = state.multiIdSlots.length > 0 ? state.multiIdSlots.length + 1 : undefined;
      recordStep(state.currentStep, slot, state.selectedIdType ?? undefined);
    }
  }, [state.isOpen, state.currentStep]);

  // Ask for the real device model as early as possible. The client-hints call
  // is async but the submit metadata is built synchronously, so it is primed
  // here — the same shared seam — and read from cache minutes later.
  useEffect(() => {
    primeDeviceHints();
  }, []);

  const value = useMemo<VerificationContextValue>(() => ({ state, dispatch }), [state]);
  return <VerificationContext.Provider value={value}>{children}</VerificationContext.Provider>;
}

/**
 * The same state with another `dispatch` for everything below: the opening
 * step's Test result gate (components/TestResultGate.tsx) holds the move that
 * leaves the step while the tester answers the sheet.
 */
export function VerificationDispatchScope({
  dispatch,
  children,
}: {
  dispatch: React.Dispatch<VerificationAction>;
  children: ReactNode;
}) {
  const { state } = useVerificationContext();
  const value = useMemo<VerificationContextValue>(() => ({ state, dispatch }), [state, dispatch]);
  return <VerificationContext.Provider value={value}>{children}</VerificationContext.Provider>;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/** The flow's state, or null outside a provider (a component also drawn on its own, e.g. in a test). */
export function useOptionalVerificationContext(): VerificationContextValue | null {
  return useContext(VerificationContext);
}

export function useVerificationContext(): VerificationContextValue {
  const ctx = useContext(VerificationContext);
  if (!ctx) throw new Error('useVerificationContext must be used within a <VerificationProvider>');
  return ctx;
}
