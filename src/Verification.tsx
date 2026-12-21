'use client';

import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from './components/icons';
import { VerificationProvider, useVerificationContext } from './context/VerificationContext';

// Bearer prefix a hosted mount authenticates with (mirrors kyc-core's
// HANDOFF_TOKEN_PREFIX and HostedVerification). A key starting with this IS a
// session, so such a mount must never start another.
const HANDOFF_TOKEN_PREFIX = 'hs_';
import { VerificationConfigProvider, useVerificationConfig, type ServerSdkConfig } from './context/VerificationConfigContext';
import { VerificationModal } from './components/VerificationModal';
import { Button } from './components/ui/button';
import { SdkFrame } from './lib/sdk-frame';
import { FlowLanguageRoot } from './i18n/FlowLanguageRoot';
import { defaultText } from './i18n/translate';
import { TriggerLabel } from './components/TriggerLabel';
import { buildThemeVars } from './lib/theme';
import { primeFaceMesh } from './liveness/face-mesh';
import { configureSpeech } from './liveness/speech';
import { mergeWorkflowConfig, overlayApplicantWorkflow } from './lib/workflow-merge';
import { documentCaptureNeedsCamera } from './lib/document-capture-methods';
import { safeReportError } from './lib/errors';
import { closeOnce } from './lib/leave-confirm';
import { isDesktopDevice } from './lib/device';
import { confirmMobileDevice, type DeviceClassResult } from './lib/device-class';
import { useSessionProgress } from './hooks/useSessionProgress';
import { resolveBaseUrl } from './lib/resolve-url';
import { createVerificationApi, VerificationApiError, type WorkflowResolutionResponse, type HandoffSessionSnapshot } from './services/api';
import { VerificationError } from './types/verification';
import { listIdTypeDefinitions } from './utils/id-definitions';
import { previewSelectionForSupportingDocuments } from './lib/supporting-documents-preview';
import { resetIntegritySignals } from './lib/integrity-signals';
import { persistentDeviceId } from './lib/fingerprint';
import { sessionStartDevice } from './lib/session-start-device';
import { startSessionOnce } from './lib/start-session-once';
import { setUploadSessionId } from './lib/upload-session';
import {
  HandoffAttemptChangedError,
  handoffRootTemplate,
  businessSubjectOf,
  handoffScope,
  resolveHandoffParent,
} from './lib/handoff-parent';
import type { StartSessionResponse } from './services/api';
import { pinnedFlowOf } from './lib/pinned-flow';
import { classifySessionStartFailure } from './lib/session-cancelled';
import { resetStepLog } from './lib/step-log';
import { resetSilentCaptures } from './lib/silent-capture-store';
import type { VerificationConfig, VerificationProps, UseVerificationReturn, VerificationStep, AnyCountry } from './types/config';
import type { SubjectType, WorkflowBusinessConfig } from './types/business';
import { handoffCaptureNeeded } from './lib/handoff-capture';
import { resumedApplicationFrom } from './lib/resumed-application';
import { applyAppCountry, resumableProgress } from './lib/app-country';
import { isBusinessFlow } from './lib/business';
import { servedCameraColourCheck } from './lib/camera-colour-switch';
import { servedTestResultPicker } from './lib/test-result';

// Lazy-loaded so the QR/handoff code (and qrcode.react) is code-split out of the
// initial bundle — it only loads when a desktop user actually reaches the gate.
const DeviceHandoffGate = lazy(() => import('./components/DeviceHandoffGate'));

/**
 * Builder-preview step driver: when `previewStep` changes, jump the flow to
 * that step, seeding prerequisite state (an ID type of the right kind) so
 * mid-flow steps render sensibly. Renders nothing; inert unless the prop is set.
 */
function PreviewStepDriver({ step }: { step: VerificationStep | null | undefined }) {
  const { state, dispatch } = useVerificationContext();
  const config = useVerificationConfig(); // effective country/idTypes (post country-select)
  const stateRef = useRef({ state, config });
  stateRef.current = { state, config };

  useEffect(() => {
    if (!step) return;
    const { state, config: cfg } = stateRef.current;
    const selectedIdType = state.selectedIdType;
    // Local curated defs ∪ server-synthesized ones, so previews work for any
    // ISO country the server grants (Global Documents). Lazy: most steps need
    // no ID at all.
    const offeredIds = () => {
      const all = listIdTypeDefinitions(cfg.country, cfg.serverConfig.idTypes);
      return cfg.idTypes?.length ? all.filter((t) => cfg.idTypes!.includes(t.key)) : all;
    };

    if (step === 'supporting-documents') {
      // A document scoped to one ID is resolved against the ID the applicant
      // verified with, and on a multi-region flow against the COUNTRY they
      // picked too. In the preview nobody has picked either, so seed the frame
      // that shows the author's own documents, or the step renders empty and
      // reads as broken.
      const pick = previewSelectionForSupportingDocuments({
        config: cfg.supportingDocuments,
        country: cfg.country,
        isOffered: (country, idType) => {
          const entries = cfg.countries;
          const entry = entries?.find((c) => c.country === country);
          if (entries && entries.length > 0 && !entry) return false;
          if (!entries?.length && country !== cfg.country) return false;
          const allowed = entry?.idTypes?.length ? entry.idTypes : undefined;
          if (allowed) return allowed.includes(idType as never);
          return listIdTypeDefinitions(country as never, cfg.serverConfig.idTypes).some(
            (t) => t.key === idType,
          );
        },
        selected: { country: state.selectedCountry, idType: selectedIdType },
      });
      if (pick) {
        // The country first: the ID list is per country, so selecting an ID
        // the old country does not offer would be dropped.
        if (pick.country !== cfg.country) dispatch({ type: 'SET_COUNTRY', payload: pick.country as never });
        dispatch({ type: 'SELECT_ID_TYPE', payload: pick.idType as never });
      }
    } else if (
      step === 'document-capture' ||
      step === 'id-input' ||
      step === 'liveness' ||
      step === 'nfc'
    ) {
      const offered = offeredIds();
      const current = offered.find((t) => t.key === selectedIdType);
      const needsDocument = step === 'document-capture' || step === 'nfc';
      const fits =
        current && (step === 'liveness' || current.requiresDocumentCapture === needsDocument);
      if (!fits) {
        const pick =
          step === 'liveness'
            ? offered[0]
            : step === 'nfc'
              ? // Chip reads live on eMRTDs — seed the passport when offered so
                // the preview shows the realistic pairing.
                offered.find((t) => t.key === 'passport') ??
                offered.find((t) => t.requiresDocumentCapture)
              : offered.find((t) => t.requiresDocumentCapture === needsDocument);
        if (pick) dispatch({ type: 'SELECT_ID_TYPE', payload: pick.key });
      }
    }
    dispatch({ type: 'SET_STEP', payload: step });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  return null;
}

// ---------------------------------------------------------------------------
// Inner component (has access to VerificationContext)
// ---------------------------------------------------------------------------

type VerificationInnerProps = VerificationProps<AnyCountry> & {
  /**
   * Pre-resolved server config, provided by WorkflowGate (flow mode) so the
   * provider skips the /config fetch — the flow resolution already carried
   * idTypes + branding (or the blocking error state).
   */
  serverConfigOverride?: ServerSdkConfig;
  /**
   * KYB only: the mapped applicant workflow's id (business.applicant.workflowId,
   * resolved server-side). Set by WorkflowGate/hosted after overlaying its
   * capture template; stamped on the applicant's own submission. Internal —
   * never a consumer prop.
   */
  applicantWorkflowId?: string;
  /**
   * WorkflowGate's hand-off for a resumed session: the session's answer, so a
   * session pinned to another published version runs that one
   * (lib/pinned-flow.ts). Internal, never a consumer prop.
   */
  onSessionStarted?: (started: StartSessionResponse) => boolean;
};

function VerificationInner({
  devUrl,
  apiKey,
  workflowId,
  applicantWorkflowId,
  onSessionStarted,
  subjectType,
  scope,
  business,
  country,
  countries,
  appCountry,
  lockCountry,
  idTypes,
  idSelectionLayout,
  multiId,
  resubmit,
  metadata,
  userId,
  userData,
  businessPrefill,
  assetsBasePath,
  enableSelfie,
  enableDocumentCapture,
  allowDocumentUpload,
  allowDocumentScan,
  documentReview,
  documentAudio,
  livenessAudio,
  enableLiveness,
  livenessMode,
  flashSequenceLength,
  maxLivenessAttempts,
  livenessBrightScreen,
  livenessGestureGuide,
  livenessGestureSet,
  livenessDirectionCount,
  selfieReview,
  deviceIntelligence,
  voiceGuidance,
  showThemeToggle,
  fullScreen,
  disableClose,
  deviceHandoff,
  consentStep,
  silentCapture,
  biometric,
  progressStyle,
  requireMobileDevice,
  defaultOpen,
  previewMode,
  previewTrustAttribution,
  previewStep,
  serverConfigOverride,
  onStart,
  onStepChange,
  onSubmit,
  onResult,
  onClose,
  onError,
  appearance,
  consent,
  success,
  texts,
  language,
  languageSelector,
  emailVerification,
  phoneVerification,
  questionnaire,
  bankAccount,
  proofOfAddress,
  supportingDocuments,
  addressCollection,
  nfc,
  ...triggerProps
}: VerificationInnerProps) {
  const { state, dispatch } = useVerificationContext();
  const prevStepRef = useRef<VerificationStep>(state.currentStep);

  // Device-handoff gate (continue-on-phone). Shown before the flow on desktop
  // when enabled; the gate owns its own session + polling and never touches the
  // KYC reducer (so SubmittedStep's auto-submit can't fire on the desktop).
  const [gateOpen, setGateOpen] = useState(false);

  // Snapshot the desktop sends to mint a handoff session — the phone renders
  // the same flow from it. `userId` rides along (an opaque reference, like
  // metadata) so a phone-completed verification still links to the org's user.
  // userData is included so greeting tokens work on the phone (the token URL is
  // already the secret, same risk level as a magic link).
  const handoffSnapshot = useMemo<HandoffSessionSnapshot>(() => ({
    country,
    ...(workflowId ? { workflowId } : {}),
    ...(idTypes ? { idTypes } : {}),
    ...(countries ? { countries } : {}),
    ...(idSelectionLayout ? { idSelectionLayout } : {}),
    // What the app said about this person's country rides the session, so the
    // phone opens on it (or is fixed to it) as this device was.
    ...(appCountry ? { appCountry, lockCountry: lockCountry === true } : {}),
    ...(multiId ? { multiId } : {}),
    ...(enableSelfie !== undefined ? { enableSelfie } : {}),
    ...(enableDocumentCapture !== undefined ? { enableDocumentCapture } : {}),
    ...(allowDocumentUpload !== undefined ? { allowDocumentUpload } : {}),
    ...(allowDocumentScan !== undefined ? { allowDocumentScan } : {}),
    ...(documentReview !== undefined ? { documentReview } : {}),
    ...(documentAudio !== undefined ? { documentAudio } : {}),
    ...(livenessAudio !== undefined ? { livenessAudio } : {}),
    ...(enableLiveness !== undefined ? { enableLiveness } : {}),
    ...(livenessMode !== undefined ? { livenessMode } : {}),
    ...(flashSequenceLength !== undefined ? { flashSequenceLength } : {}),
    ...(maxLivenessAttempts !== undefined ? { maxLivenessAttempts } : {}),
    ...(livenessBrightScreen !== undefined ? { livenessBrightScreen } : {}),
    ...(livenessGestureGuide !== undefined ? { livenessGestureGuide } : {}),
    ...(livenessGestureSet !== undefined ? { livenessGestureSet } : {}),
    ...(livenessDirectionCount !== undefined ? { livenessDirectionCount } : {}),
    ...(selfieReview !== undefined ? { selfieReview } : {}),
    ...(deviceIntelligence !== undefined ? { deviceIntelligence } : {}),
    ...(deviceHandoff !== undefined ? { deviceHandoff } : {}),
    ...(consentStep !== undefined ? { consentStep } : {}),
    ...(silentCapture !== undefined ? { silentCapture } : {}),
    ...(biometric ? { biometric } : {}),
    ...(requireMobileDevice !== undefined ? { requireMobileDevice } : {}),
    ...(voiceGuidance !== undefined ? { voiceGuidance } : {}),
    ...(showThemeToggle !== undefined ? { showThemeToggle } : {}),
    ...(progressStyle !== undefined ? { progressStyle } : {}),
    ...(fullScreen !== undefined ? { fullScreen } : {}),
    ...(disableClose !== undefined ? { disableClose } : {}),
    ...(appearance ? { appearance: appearance as Record<string, unknown> } : {}),
    ...(consent ? { consent: consent as Record<string, unknown> } : {}),
    ...(success ? { success: success as Record<string, unknown> } : {}),
    ...(texts ? { texts } : {}),
    ...(language ? { language } : {}),
    ...(languageSelector !== undefined ? { languageSelector } : {}),
    ...(questionnaire ? { questionnaire: questionnaire as { fields: unknown[] } } : {}),
    ...(bankAccount ? { bankAccount } : {}),
    ...(emailVerification ? { emailVerification } : {}),
    ...(phoneVerification ? { phoneVerification } : {}),
    ...(proofOfAddress ? { proofOfAddress } : {}),
    ...(supportingDocuments ? { supportingDocuments } : {}),
    ...(addressCollection ? { addressCollection } : {}),
    ...(nfc ? { nfc } : {}),
    ...(metadata ? { metadata } : {}),
    ...(userId ? { userId } : {}),
    ...(userData ? { userData } : {}),
    ...(businessPrefill ? { businessPrefill } : {}),
    // KYB without a workflow: the server classifies the session by these, and
    // runs the business submission from them (Core's verify-business-direct).
    // An individual mount sends neither, so its request is unchanged.
    ...(subjectType === 'business' ? { subjectType } : {}),
    ...(subjectType === 'business' && business ? { business } : {}),
    ...(assetsBasePath ? { assetsBasePath } : {}),
  }), [subjectType, business, country, workflowId, idTypes, countries, idSelectionLayout, multiId, enableSelfie, enableDocumentCapture, allowDocumentUpload, allowDocumentScan, documentReview, documentAudio, livenessAudio, enableLiveness, livenessMode, flashSequenceLength, maxLivenessAttempts, livenessBrightScreen, livenessGestureGuide, livenessGestureSet, livenessDirectionCount, selfieReview, deviceIntelligence, deviceHandoff, consentStep, silentCapture, biometric, requireMobileDevice, voiceGuidance, showThemeToggle, progressStyle, fullScreen, disableClose, appearance, consent, success, texts, language, languageSelector, emailVerification, phoneVerification, questionnaire, bankAccount, proofOfAddress, supportingDocuments, addressCollection, nfc, metadata, userId, userData, businessPrefill, assetsBasePath]);

  // Pre-load MediaPipe Face Mesh model as soon as the SDK mounts and apply the
  // voice-guidance config (enabled + language) for the spoken liveness prompts.
  // Preview mode renders camera placeholders, so the ~4MB model is never needed.
  useEffect(() => {
    // Business (KYB) flows have no camera/liveness step — never load the model
    // — UNLESS the workflow verifies the applicant in-flow (the individual
    // capture leg runs after the application steps).
    const businessNeedsCapture =
      subjectType === 'business' && business?.applicant?.verification === true;
    if (enableLiveness !== false && !previewMode && (subjectType !== 'business' || businessNeedsCapture)) {
      // From the server this mount talks to, with the public CDN behind it.
      // An invalid key resolves no server (the flow reports that itself).
      let serverUrl: string | undefined;
      try {
        serverUrl = resolveBaseUrl(apiKey, devUrl);
      } catch {
        serverUrl = undefined;
      }
      primeFaceMesh({ serverUrl, assetsBasePath });
    }
    configureSpeech(voiceGuidance);
  }, [voiceGuidance]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fire onStepChange when the step changes
  useEffect(() => {
    if (state.currentStep !== prevStepRef.current) {
      prevStepRef.current = state.currentStep;
      onStepChange?.(state.currentStep);
    }
  }, [state.currentStep, onStepChange]);

  // (Step journey recording lives in VerificationProvider — the seam every mount
  // variant shares, hosted pages included.)

  // Fire onError when a technical error is set. `state.error` is a typed
  // VerificationError (still an Error), so consumers can narrow on `error.code`.
  useEffect(() => {
    if (state.error) {
      safeReportError(onError, state.error);
    }
  }, [state.error, onError]);

  // Seed any pre-filled userData into the reducer. Shared by both entry paths.
  const seedUserData = useCallback(() => {
    if (userData) {
      dispatch({ type: 'SET_USER_DATA', payload: {
        ...(userData.firstName ? { firstName: userData.firstName } : {}),
        ...(userData.lastName ? { lastName: userData.lastName } : {}),
        ...(userData.dateOfBirth ? { dateOfBirth: userData.dateOfBirth } : {}),
      }});
    }
  }, [dispatch, userData]);

  // Offer handoff only on desktop, when enabled, and when the flow has a
  // capture/upload step a phone camera helps with. Individual flows: liveness or
  // document capture (skips pure number-only-no-liveness flows). KYB flows: the
  // applicant's in-flow KYC or company-document uploads — a bare registry lookup
  // (all typed) has nothing to hand off to a phone for.
  const cameraNeeded = handoffCaptureNeeded({
    scope,
    subjectType,
    enableLiveness,
    enableDocumentCapture,
    allowDocumentScan,
    allowDocumentUpload,
    addressCollection,
    business,
  });

  // Mobile-only workflows: kick off the hardware confirmation as soon as the
  // SDK mounts. The motion probe listens for up to ~1s, so doing it here keeps
  // the trigger click instant; handleOpen just awaits the same promise.
  const deviceCheckRef = useRef<Promise<DeviceClassResult> | null>(null);
  const confirmDevice = useCallback(() => {
    deviceCheckRef.current = deviceCheckRef.current ?? confirmMobileDevice();
    return deviceCheckRef.current;
  }, []);
  useEffect(() => {
    if (requireMobileDevice === true && !previewMode) void confirmDevice();
  }, [requireMobileDevice, previewMode, confirmDevice]);

  // One client for the session calls, built from the same inputs the config
  // provider uses — this component renders that provider, so it sits above it.
  const sessionApiRef = useRef(createVerificationApi(resolveBaseUrl(apiKey, devUrl), apiKey));

  // Start (or resume) the server-side session for this attempt.
  //
  // Deliberately on OPEN rather than on mount: a page that merely renders the
  // trigger would otherwise mint a session for every visitor who never engages.
  //
  // Skipped in two cases. Preview never touches the server. A hosted mount
  // already IS a session — it authenticates with an `hs_` bearer rather than an
  // API key — so starting another would orphan the one it is running in.
  //
  // Best-effort by contract: sessions are for resuming and visibility, and a
  // failure here must never stop someone verifying.
  // Persist progress as the user advances (no-ops without a session).
  useSessionProgress(sessionApiRef.current, state, dispatch);

  // One attempt per scope (key, server, workflow, user). The flow and the
  // phone handoff both wait on the SAME promise, so "continue on your phone"
  // is bound to the attempt this device started rather than racing it.
  const sessionScope = handoffScope({
    apiKey, devUrl, workflowId, externalUserId: userId ?? metadata?.userId,
  });
  const sessionScopeRef = useRef(sessionScope);
  const onSessionStartedRef = useRef(onSessionStarted);
  onSessionStartedRef.current = onSessionStarted;
  // A resumed session's progress, held for one render while the flow moves to
  // the session's pinned version (lib/pinned-flow.ts).
  const [pendingRestore, setPendingRestore] = useState<StartSessionResponse['progress'] | null>(null);
  // The camera colour check switch as /session/start served it on the
  // session's snapshot (lib/camera-colour-switch.ts): the provider folds it
  // into the served config. Only ever from the server.
  const [sessionColourCheck, setSessionColourCheck] = useState<boolean | undefined>(undefined);
  // The tester's result card switch, the same way (lib/test-result.ts).
  const [sessionTestPicker, setSessionTestPicker] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    if (!pendingRestore) return;
    dispatch({ type: 'RESTORE_PROGRESS', payload: pendingRestore, flow: restoreFlowRef.current });
    setPendingRestore(null);
  }, [pendingRestore]); // eslint-disable-line react-hooks/exhaustive-deps
  sessionScopeRef.current = sessionScope;
  // Read when a session starts, which may be after the flow's countries changed.
  const countriesRef = useRef(countries);
  countriesRef.current = countries;
  // What a restored snapshot is checked against (the saved bank account restores only while the step offers its country).
  const restoreFlow = { bankAccount, business: isBusinessFlow({ subjectType, business, scope }) };
  const restoreFlowRef = useRef(restoreFlow);
  restoreFlowRef.current = restoreFlow;
  const handoffSnapshotRef = useRef(handoffSnapshot);
  handoffSnapshotRef.current = handoffSnapshot;
  const startRef = useRef<{
    scope: string; failed: boolean; promise: Promise<StartSessionResponse | null>;
  } | null>(null);

  // One /session/start for this scope.
  const mintSession = useCallback((): Promise<StartSessionResponse> => {
    const input = {
      externalUserId: userId ?? metadata?.userId,
      workflowId,
      // Anonymous mounts resume by device: without a userId the server
      // has nothing else to find the previous attempt by, and every
      // relaunch minted a fresh session.
      deviceRef: persistentDeviceId(),
      // What this browser is, sent up front: the dashboard's in-progress
      // row shows Device and Source from the moment the SDK loads, and its
      // fingerprint, so a session declined before it submits still has a
      // device report (lib/session-start-device.ts).
      device: sessionStartDevice(deviceIntelligence),
    };
    // A prop-configured mount records its flow on the attempt, so a phone
    // session bound to it walks the same flow. A workflow mount sends
    // none: the server takes the published workflow.
    const template = workflowId ? undefined : handoffRootTemplate(handoffSnapshotRef.current);
    // Collapsed at MODULE scope, not just per instance: StrictMode remounts
    // the component with fresh refs, so the per-instance guard in beginSession
    // still let each launch mint TWO sessions: the flow adopted one and the
    // other sat on the org's list forever as a "Not started" ghost. Both mounts
    // now share one in-flight request (and therefore one session).
    return startSessionOnce(sessionScope, async () => {
      if (!template) return sessionApiRef.current.startSession(input);
      try {
        return await sessionApiRef.current.startSession({ ...input, config: template });
      } catch (err) {
        // The server could not read the flow as sent. Starting matters more
        // than recording it: the attempt starts as it always has, and the
        // phone's session is then created on its own.
        // A business mount keeps what it verifies: started bare, it would be
        // filed as a person's and its business submission refused.
        if (err instanceof VerificationApiError && err.statusCode === 400) {
          const subject = businessSubjectOf(template);
          return sessionApiRef.current.startSession(subject ? { ...input, config: subject } : input);
        }
        throw err;
      }
    });
  }, [deviceIntelligence, metadata, sessionScope, userId, workflowId]);

  const beginSession = useCallback((retry = false): Promise<StartSessionResponse | null> => {
    if (previewMode || apiKey.startsWith(HANDOFF_TOKEN_PREFIX)) return Promise.resolve(null);
    const current = startRef.current;
    // A failed start is only tried again when asked to (the gate's Try again).
    if (current && current.scope === sessionScope && !(retry && current.failed)) return current.promise;
    const entry: NonNullable<typeof startRef.current> = {
      scope: sessionScope, failed: false, promise: Promise.resolve(null),
    };
    entry.promise = (async () => {
      try {
        const started = await mintSession();
        // The mount moved to another key or user while this was out: the
        // answer belongs to an attempt nobody is looking at any more.
        if (sessionScopeRef.current !== sessionScope) return started;
        dispatch({ type: 'SET_SESSION_ID', payload: started.sessionId });
        setUploadSessionId(started.sessionId);
        setSessionColourCheck(servedCameraColourCheck(started.configSnapshot?.cameraColourCheck));
        setSessionTestPicker(servedTestResultPicker(started.configSnapshot?.testResultPicker));
        // A resumed session pinned to another published version runs that
        // version: /verify judges it by its own config (lib/pinned-flow.ts).
        const flowMoved = onSessionStartedRef.current?.(started) === true;
        // Resuming: put the user back where they were. Media references have been
        // pruned server-side of anything that expired, so a restored capture slot
        // is one whose bytes genuinely still exist.
        // Not when it was saved in a country this flow no longer offers (lib/app-country.ts).
        if (started.progress && resumableProgress(started.progress, { countries: countriesRef.current })) {
          // Onto the pinned flow once it has rendered, when the flow moved: the
          // restore reads the flow (the bank step, the countries).
          if (flowMoved) setPendingRestore(started.progress);
          else dispatch({ type: 'RESTORE_PROGRESS', payload: started.progress, flow: restoreFlowRef.current });
        }
        // A KYB application whose business half already committed: the
        // submitting screen replays it rather than sending a second one the
        // server refuses (lib/resumed-application.ts).
        dispatch({ type: 'SET_RESUMED_APPLICATION', payload: resumedApplicationFrom(started) });
        return started;
      } catch (err) {
        entry.failed = true;
        // Resuming is a convenience; verifying is not conditional on it. The one
        // refusals that DO stop the flow are a cancelled or declined session, or
        // a refused repeat (lib/repeat-refusal.ts):
        // the applicant must not be walked into captures the server will refuse.
        const failure = classifySessionStartFailure(err);
        if (failure.kind === 'cancelled') {
          dispatch({ type: 'SET_SESSION_CANCELLED', payload: { message: failure.message } });
        } else if (failure.kind === 'declined') {
          dispatch({ type: 'SET_SESSION_DECLINED', payload: failure.declined });
        } else if (failure.kind === 'repeat') {
          dispatch({ type: 'SET_SESSION_REPEAT', payload: failure.repeat });
        }
        return null;
      }
    })();
    startRef.current = entry;
    return entry.promise;
  }, [apiKey, dispatch, mintSession, previewMode, sessionScope]);

  /**
   * One more try at the session, just before a submission names it
   * (lib/submit-session.ts): the id only, never the stored progress, which is
   * older than what the person has entered since. Refusals are thrown for the
   * submission to answer.
   */
  const ensureSubmitSession = useCallback(async (): Promise<string | null> => {
    const started = await mintSession();
    if (sessionScopeRef.current !== sessionScope) return null;
    dispatch({ type: 'SET_SESSION_ID', payload: started.sessionId });
    setUploadSessionId(started.sessionId);
    return started.sessionId;
  }, [dispatch, mintSession, sessionScope]);
  // A preview starts no session, and a hosted page's token is its session.
  const startsSessions = !previewMode && !apiKey.startsWith(HANDOFF_TOKEN_PREFIX);

  /**
   * The attempt a phone session is bound to (lib/handoff-parent.ts). Starts it
   * if the flow has not yet; `retry` starts it again after a failure.
   */
  const ensureHandoffParent = useCallback(async (retry = false): Promise<string | undefined> => {
    // Preview mints nothing real, and a session token is its own attempt.
    if (previewMode || apiKey.startsWith(HANDOFF_TOKEN_PREFIX)) return undefined;
    const started = await beginSession(retry);
    if (sessionScopeRef.current !== sessionScope) throw new HandoffAttemptChangedError();
    return resolveHandoffParent(started, Boolean(workflowId));
  }, [apiKey, beginSession, previewMode, sessionScope, workflowId]);

  const handleOpen = useCallback(async () => {
    resetIntegritySignals(); // fresh capture-integrity slate per session
    resetStepLog(); // fresh step journey per session
    resetSilentCaptures(); // silent-capture frames belong to one verification
    seedUserData();
    onStart?.();
    // Every open asks the server again. The page keeps one mount across runs,
    // and reusing the first run's start reopened a session already submitted:
    // the server never got to say "already verified", and the phone gate
    // failed to make a link from the spent session. An attempt still in
    // progress is resumed by the server, so nothing is duplicated.
    startRef.current = null;
    void beginSession();

    // Mobile-only workflow: the flow may start ONLY on a confirmed handheld.
    // confirmMobileDevice reads hardware (GPU renderer + motion sensor), so a
    // desktop in responsive/device-emulation mode is rejected. Preview mode is
    // exempt — the builder preview always runs on the author's desktop.
    if (requireMobileDevice === true && !previewMode) {
      const { deviceClass } = await confirmDevice();
      if (deviceClass !== 'mobile') {
        setGateOpen(true); // QR gate, or the notice when handoff is off
        return;
      }
      dispatch({ type: 'OPEN_MODAL' });
      return;
    }

    if (deviceHandoff !== false && cameraNeeded && isDesktopDevice()) {
      setGateOpen(true);
    } else {
      dispatch({ type: 'OPEN_MODAL' });
    }
  }, [dispatch, onStart, seedUserData, deviceHandoff, cameraNeeded, requireMobileDevice, previewMode, confirmDevice, beginSession]);

  // Preview/embedded surfaces: start the flow immediately, no trigger button.
  // Skips the handoff gate — an auto-opened preview never hands off.
  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (!defaultOpen || autoOpenedRef.current) return;
    autoOpenedRef.current = true;
    resetIntegritySignals();
    resetStepLog();
    resetSilentCaptures();
    seedUserData();
    onStart?.();
    void beginSession();
    // A mobile-only workflow gates the auto-open too — otherwise `defaultOpen`
    // would be a silent bypass of the whole setting.
    if (requireMobileDevice === true && !previewMode) {
      void confirmDevice().then(({ deviceClass }) => {
        if (deviceClass === 'mobile') dispatch({ type: 'OPEN_MODAL' });
        else setGateOpen(true);
      });
      return;
    }
    dispatch({ type: 'OPEN_MODAL' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultOpen]);

  // User chose to verify on this computer: leave the gate, start the flow.
  const handleContinueHere = useCallback(() => {
    setGateOpen(false);
    dispatch({ type: 'OPEN_MODAL' });
  }, [dispatch]);

  // Refused as a repeat at the session start (lib/repeat-refusal.ts) while the
  // "continue on your phone" gate is up: there is no phone link to make, so the
  // gate gives way to the flow, which opens on "You're already verified"
  // instead of "Couldn't create the link".
  useEffect(() => {
    if (!gateOpen || !state.sessionRepeat) return;
    setGateOpen(false);
    dispatch({ type: 'OPEN_MODAL' });
  }, [gateOpen, state.sessionRepeat, dispatch]);

  const handleGateClose = useCallback(() => {
    setGateOpen(false);
    onClose?.();
  }, [onClose]);

  // The host hears one close per opening of the flow: a close reported again
  // before the modal has gone (a second click on the X while it animates out)
  // is the same close (lib/leave-confirm.ts closeOnce).
  const closeOnceRef = useRef(closeOnce());
  useEffect(() => {
    if (state.isOpen) closeOnceRef.current.reopen();
  }, [state.isOpen]);
  const handleClose = useCallback(() => {
    if (!closeOnceRef.current.take()) return;
    dispatch({ type: 'CLOSE_MODAL' });
    onClose?.();
  }, [dispatch, onClose]);

  return (
    <VerificationConfigProvider
      devUrl={devUrl}
      apiKey={apiKey}
      workflowId={workflowId}
      ensureHandoffParent={ensureHandoffParent}
      ensureSubmitSession={startsSessions ? ensureSubmitSession : undefined}
      applicantWorkflowId={applicantWorkflowId}
      serverConfigOverride={serverConfigOverride}
      sessionCameraColourCheck={sessionColourCheck}
      sessionTestResultPicker={sessionTestPicker}
      subjectType={subjectType}
      scope={scope}
      business={business}
      country={country as AnyCountry}
      countries={countries}
      idTypes={idTypes}
      idSelectionLayout={idSelectionLayout}
      multiId={multiId}
      resubmit={resubmit}
      metadata={metadata}
      userId={userId}
      userData={userData}
      enableSelfie={enableSelfie}
      enableDocumentCapture={enableDocumentCapture}
      allowDocumentUpload={allowDocumentUpload}
      allowDocumentScan={allowDocumentScan}
      documentReview={documentReview}
      documentAudio={documentAudio}
      livenessAudio={livenessAudio}
      enableLiveness={enableLiveness}
      livenessMode={livenessMode}
      flashSequenceLength={flashSequenceLength}
      maxLivenessAttempts={maxLivenessAttempts}
      livenessBrightScreen={livenessBrightScreen}
      livenessGestureGuide={livenessGestureGuide}
      livenessGestureSet={livenessGestureSet}
      livenessDirectionCount={livenessDirectionCount}
      selfieReview={selfieReview}
      deviceIntelligence={deviceIntelligence}
      deviceHandoff={deviceHandoff}
      consentStep={consentStep}
      silentCapture={silentCapture}
      biometric={biometric}
      progressStyle={progressStyle}
      requireMobileDevice={requireMobileDevice}
      assetsBasePath={assetsBasePath}
      appearance={appearance}
      consent={consent}
      success={success}
      texts={texts}
      language={language}
      languageSelector={languageSelector}
      emailVerification={emailVerification}
      phoneVerification={phoneVerification}
      questionnaire={questionnaire}
      bankAccount={bankAccount}
      proofOfAddress={proofOfAddress}
      supportingDocuments={supportingDocuments}
      addressCollection={addressCollection}
      nfc={nfc}
      previewMode={previewMode}
      previewTrustAttribution={previewTrustAttribution}
      onSubmit={onSubmit}
      onResult={onResult}
      onClose={handleClose}
      onError={onError}
    >
      <FlowLanguageRoot>
      {previewStep !== undefined && <PreviewStepDriver step={previewStep} />}
      {!defaultOpen && (
        <Button
          {...triggerProps}
          onClick={() => void handleOpen()}
          style={{ ...buildThemeVars(appearance), ...triggerProps.style }}
        >
          {triggerProps.children ?? <TriggerLabel companyName={appearance?.companyName} />}
        </Button>
      )}

      {gateOpen && (
        <Suspense fallback={null}>
          <DeviceHandoffGate
            snapshot={handoffSnapshot}
            onContinueHere={handleContinueHere}
            onClose={handleGateClose}
            showThemeToggle={showThemeToggle}
            disableClose={disableClose}
            mobileOnly={requireMobileDevice === true}
            noHandoff={requireMobileDevice === true && deviceHandoff === false}
          />
        </Suspense>
      )}

      <VerificationModal open={state.isOpen} onClose={handleClose} showThemeToggle={showThemeToggle} disableClose={disableClose} fullScreen={fullScreen} />
      </FlowLanguageRoot>
    </VerificationConfigProvider>
  );
}

// ---------------------------------------------------------------------------
// Flow gate — resolves a published flow before the SDK renders
// ---------------------------------------------------------------------------

// Map a flow-resolution failure to a user-facing message + typed code. Every
// failure is blocking: running with silently different config (ignoring the
// flow) would be worse than stopping. A page reload retries.
// `messageKey` names the catalogue text for a message the SDK wrote, so the
// blocking screen shows it in the flow's language; `message` stays English for
// the integrator's onError.
function describeFlowError(err: unknown): {
  message: string;
  messageKey?: string;
  statusCode?: number;
  code: VerificationError['code'];
} {
  if (err instanceof VerificationApiError) {
    if (err.statusCode === 404) {
      return {
        message: defaultText('general.flowError.notFound'),
        messageKey: 'general.flowError.notFound',
        statusCode: 404,
        code: 'invalid_workflow',
      };
    }
    if (err.statusCode === 401) {
      return {
        message: defaultText('general.configError.invalidApiKey'),
        messageKey: 'general.configError.invalidApiKey',
        statusCode: 401,
        code: 'invalid_api_key',
      };
    }
    if (err.statusCode === 403) {
      return {
        message: err.message || defaultText('general.flowError.forbidden'),
        messageKey: err.message ? undefined : 'general.flowError.forbidden',
        statusCode: 403,
        code: 'invalid_workflow',
      };
    }
    return { message: err.message, statusCode: err.statusCode, code: 'unknown' };
  }
  if (err instanceof TypeError) {
    return {
      message: defaultText('general.flowError.network'),
      messageKey: 'general.flowError.network',
      code: 'network_error',
    };
  }
  if (err instanceof Error) return { message: err.message, code: 'unknown' };
  return { message: defaultText('general.flowError.failed'), messageKey: 'general.flowError.failed', code: 'unknown' };
}

type WorkflowGateState =
  | { phase: 'loading' }
  | { phase: 'ready'; flow: WorkflowResolutionResponse }
  | { phase: 'error'; override: ServerSdkConfig };

/**
 * Wraps VerificationInner when a `workflowId` prop is set: fetches the published flow,
 * merges its config over the props (flow wins), and hands the resolution's
 * idTypes/branding to the provider as a pre-resolved server config (so /config
 * is never fetched — one round trip). Failures render the normal SDK shell
 * with a fatal server-config error, so the trigger opens the modal's blocking
 * error screen instead of a silently different flow.
 */
function WorkflowGate(props: VerificationInnerProps) {
  const { apiKey, devUrl, workflowId, defaultOpen, appearance, onError } = props;
  const api = useMemo(
    () => createVerificationApi(resolveBaseUrl(apiKey, devUrl), apiKey),
    [apiKey, devUrl],
  );
  const [state, setState] = useState<WorkflowGateState>({ phase: 'loading' });
  // A resumed session pinned to another published version runs that version
  // (lib/pinned-flow.ts). Same mount, same reducer: only the flow's config moves.
  // True when it moved, so the progress is restored onto the pinned flow.
  const stateRef = useRef(state);
  stateRef.current = state;
  const adoptSessionFlow = useCallback((started: StartSessionResponse): boolean => {
    const current = stateRef.current;
    if (current.phase !== 'ready') return false;
    const pinned = pinnedFlowOf(current.flow, started);
    if (!pinned) return false;
    setState({ phase: 'ready', flow: pinned });
    return true;
  }, []);
  // Report the failure to onError at most once per api+workflowId (StrictMode
  // double-mounts the effect in dev).
  const reportedRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setState({ phase: 'loading' });
    api
      .workflow(workflowId!)
      .then((flow) => {
        if (!cancelled) setState({ phase: 'ready', flow });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const { message, messageKey, statusCode, code } = describeFlowError(err);
        setState({
          phase: 'error',
          override: { status: 'error', idTypes: [], error: message, errorKey: messageKey, statusCode, fatal: true },
        });
        const reportKey = `${workflowId}`;
        if (reportedRef.current !== reportKey) {
          reportedRef.current = reportKey;
          safeReportError(onError, new VerificationError(code, message));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [api, workflowId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state.phase === 'loading') {
    // Keep the trigger visible (disabled) while the flow loads so the page
    // doesn't jump; auto-open surfaces render nothing until ready.
    if (defaultOpen) return null;
    // `className` has to come along, or the placeholder is not the same button:
    // a consumer's `w-full` (or any sizing) is dropped and it collapses to its
    // content width, then snaps back to full width once the flow resolves —
    // the exact jump this branch exists to prevent.
    const { children, className, style } = props;
    return (
      <Button
        disabled
        aria-busy
        className={className}
        style={{ ...buildThemeVars(appearance), ...style }}
      >
        <Loader2 className="me-2 h-4 w-4 shrink-0 animate-spin" aria-hidden />
        {children ?? <TriggerLabel companyName={appearance?.companyName} language={props.language} />}
      </Button>
    );
  }

  if (state.phase === 'error') {
    // Country may be absent in flow mode; the blocking error screen renders
    // before anything country-dependent, so any placeholder is safe.
    return (
      <VerificationInner
        {...applyAppCountry(props, props.country)}
        country={props.country ?? 'NG'}
        serverConfigOverride={state.override}
      />
    );
  }

  // KYB: overlay the mapped applicant workflow's capture template (and record
  // its id for stamping) over the merged config — see overlayApplicantWorkflow.
  // The merge lets the workflow's country replace the app's, so the app's own
  // `country` is applied last, onto the countries the workflow offers
  // (lib/app-country.ts).
  const merged = applyAppCountry(overlayApplicantWorkflow(
    state.flow.applicantWorkflow,
    mergeWorkflowConfig(state.flow.config, props as unknown as Record<string, unknown>),
  ) as unknown as VerificationInnerProps, props.country);
  return (
    <VerificationInner
      {...merged}
      onSessionStarted={adoptSessionFlow}
      serverConfigOverride={{
        status: 'ready',
        idTypes: state.flow.idTypes,
        environment: state.flow.environment,
        branding: state.flow.branding,
        geoCountry: state.flow.geoCountry,
        addressSearch: state.flow.addressSearch,
        addressSearchMode: state.flow.addressSearchMode,
        addressBook: state.flow.addressBook,
        mapsFrameUrl: state.flow.mapsFrameUrl,
        // The platform's switch rides the served flow config only (never a prop).
        cameraColourCheck: servedCameraColourCheck(state.flow.config.cameraColourCheck),
        // So does the tester's result card (lib/test-result.ts).
        testResultPicker: servedTestResultPicker(state.flow.config.testResultPicker),
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Public component  <Verification />
// ---------------------------------------------------------------------------

export function Verification<C extends AnyCountry>(props: VerificationProps<C>) {
  // Fail loud at integration time (same contract as an invalid key prefix):
  // without a flow there is nothing to derive the country from. Business (KYB)
  // configs carry their registry country on the business block instead.
  const businessCountry = props.subjectType === 'business' ? props.business?.country : undefined;
  if (!props.workflowId && !props.country && !businessCountry) {
    throw new VerificationError('unknown', 'Verification requires a `country` prop unless a `workflowId` is provided.');
  }
  const inner = {
    ...props,
    // Prop-configured business mounts (builder preview) have no top-level
    // country — the business block's registry country is the effective one.
    country: props.country ?? businessCountry,
  } as unknown as VerificationInnerProps;
  return (
    // Shadow-DOM style isolation: the SDK carries its own stylesheet and the
    // host app's CSS cannot reach in (nor the SDK's out). `styleIsolation={
    // false}` restores the light-DOM mount, which needs the global
    // `@toden/react/styles.css` import — the hosted page's mode.
    <SdkFrame isolate={props.styleIsolation !== false}>
      <VerificationProvider>
        {props.workflowId ? <WorkflowGate {...inner} /> : <VerificationInner {...inner} />}
      </VerificationProvider>
    </SdkFrame>
  );
}

// ---------------------------------------------------------------------------
// Public hook  useVerification()
// ---------------------------------------------------------------------------

export function useVerification<C extends AnyCountry>(config: VerificationConfig<C>): UseVerificationReturn {
  const { state, dispatch } = useVerificationContext();

  const prevStepRef = useRef<VerificationStep>(state.currentStep);

  // Apply the voice-guidance config (enabled + language) for spoken prompts.
  useEffect(() => {
    configureSpeech(config.voiceGuidance);
  }, [config.voiceGuidance]);

  useEffect(() => {
    if (state.currentStep !== prevStepRef.current) {
      prevStepRef.current = state.currentStep;
      config.onStepChange?.(state.currentStep);
    }
  }, [state.currentStep, config.onStepChange]);


  useEffect(() => {
    if (state.error) {
      safeReportError(config.onError, state.error);
    }
  }, [state.error, config.onError]);

  const open = useCallback(() => {
    dispatch({ type: 'OPEN_MODAL' });
    config.onStart?.();
  }, [dispatch, config.onStart]);

  const close = useCallback(() => {
    dispatch({ type: 'CLOSE_MODAL' });
    config.onClose?.();
  }, [dispatch, config.onClose]);

  return {
    open,
    close,
    isOpen: state.isOpen,
    currentStep: state.isOpen ? state.currentStep : null,
  };
}
