'use client';

import type { WorkflowBankAccountConfig } from '../lib/bank-account';
import React from 'react';
import { VerificationProvider } from '../context/VerificationContext';
import { HostedLifecycle, HostedSessionSync } from './HostedSessionSync';
import { VerificationConfigProvider, type ServerSdkConfig } from '../context/VerificationConfigContext';
import { FlowLanguageRoot } from '../i18n/FlowLanguageRoot';
import { overlayApplicantWorkflow } from '../lib/workflow-merge';
import { documentCaptureNeedsCamera } from '../lib/document-capture-methods';
import { HostedFlowInner } from './HostedFlowInner';
import { PhoneCaptureRunContext } from '../lib/phone-capture-context';
import { phoneOpeningRestore } from '../lib/phone-capture';
import { HANDOFF_TOKEN_PREFIX } from './token';
import type { HandoffBootstrapResponse, VerificationApi } from '../services/api';
import type { VerificationError, VerificationSubmission, VerificationResult } from '../types/verification';
import type {
  AnyCountry,
  AnyIdType,
  EmailVerificationConfig,
  VerificationAppearance,
  VerificationConsentContent,
  VerificationSuccessContent,
  PhoneVerificationConfig,
  QuestionnaireConfig,
  ProofOfAddressConfig,
  NfcConfig,
  ProgressStyle,
  VoiceGuidanceOption,
  AddressCollectionConfig,
  SupportingDocumentsConfig,
} from '../types/config';
import type { SubjectType, WorkflowBusinessConfig } from '../types/business';
import { handoffCaptureNeeded } from '../lib/handoff-capture';
import { applyAppCountry, hostedCountry, type AppCountryConfig } from '../lib/app-country';
import { servedCameraColourCheck } from '../lib/camera-colour-switch';
import { servedTestResultPicker } from '../lib/test-result';
// The hosted flow itself: providers seeded from the session's config snapshot,
// wrapping the same steps an embedded <Verification/> runs. Split out of
// HostedVerification.tsx, which is now just the entry point and its three terminal
// screens (loading, already-completed, unavailable).


// Hosted flow — seeds the providers from the bootstrap and runs the steps
// ---------------------------------------------------------------------------

export function HostedFlow({
  token,
  api,
  bootstrap,
  embedded = false,
  country,
  lockCountry,
  onClose,
  onStart,
  onStepChange,
  onSubmit,
  onResult,
  onError,
}: {
  token: string;
  api: VerificationApi;
  bootstrap: HandoffBootstrapResponse;
  /** Mounted inside a host application (see HostedVerification.embedded). */
  embedded?: boolean;
  /** The country the link named for this person, and whether the flow is fixed to it (hosted-props.ts). */
  country?: string;
  lockCountry?: boolean;
  onClose?: () => void;
  onStart?: () => void;
  onStepChange?: (step: import('../types/config').VerificationStep) => void;
  onSubmit?: (submission: VerificationSubmission) => void;
  onResult?: (result: VerificationResult) => void;
  onError?: (error: VerificationError) => void;
}) {
  const snap = bootstrap.configSnapshot;
  const isBusiness = snap.subjectType === 'business' && !!snap.business;
  // KYB: overlay the mapped applicant workflow's capture template (resolved by
  // the bootstrap) over the snapshot — same treatment as WorkflowGate's embed
  // path. No-op when nothing was mapped.
  const leg = overlayApplicantWorkflow(
    bootstrap.applicantWorkflow,
    snap as unknown as Record<string, unknown>,
  ) as typeof snap & { applicantWorkflowId?: string };
  // Offer "continue on your phone" only when the flow has a capture/upload step
  // a phone camera actually helps with (mirrors <Verification/>). Individual flows:
  // liveness or document capture. KYB flows: the applicant's in-flow KYC or
  // company-document uploads (photograph on a phone) — a bare registry lookup
  // (all typed) gains nothing. The workflow/hosted-link can also switch handoff
  // off (`deviceHandoff: false`); default on.
  const captureNeeded = handoffCaptureNeeded({
    ...snap,
    subjectType: isBusiness ? 'business' : snap.subjectType,
  });
  // A capture phone's own flow (lib/phone-capture.ts) never hands off again.
  const handBack = snap.handBack ?? null;
  const cameraNeeded = snap.deviceHandoff !== false && captureNeeded && !handBack;
  // The country named for this person: the link's own (`?country=`) first,
  // else the one the session carries from the app that minted it. Applied onto
  // the countries the flow offers, exactly as the embedded SDK applies its
  // `country` prop (lib/app-country.ts).
  const named = hostedCountry(country) ?? snap.appCountry;
  const locked = country ? lockCountry === true : snap.lockCountry === true;
  const placed = applyAppCountry<AppCountryConfig>(
    { country: leg.country, countries: leg.countries as Array<{ country: string }> | undefined, lockCountry: locked },
    named,
  );
  // A returning capture phone restores the computer's progress before its
  // first paint and opens on the step it was scanned for, never an earlier
  // one (lib/phone-capture.ts). Every other flow restores in HostedSessionSync.
  const phoneRestore = phoneOpeningRestore(
    handBack,
    bootstrap.progress,
    { countries: placed.countries as Array<{ country: string }> | undefined },
    { bankAccount: snap.bankAccount as WorkflowBankAccountConfig | undefined, business: isBusiness },
  );
  // What a phone continuing this session must carry too.
  const carried = placed.appCountry ? { ...snap, appCountry: placed.appCountry, lockCountry: locked } : snap;
  const serverConfigOverride: ServerSdkConfig = {
    status: 'ready',
    idTypes: bootstrap.idTypes,
    environment: bootstrap.environment,
    branding: bootstrap.branding,
    geoCountry: bootstrap.geoCountry,
    googleMapsBrowserKey: bootstrap.googleMapsBrowserKey,
    addressSearch: bootstrap.addressSearch,
    addressSearchMode: bootstrap.addressSearchMode,
    addressBook: bootstrap.addressBook,
    // The platform's switch, from the snapshot Core served (lib/camera-colour-switch.ts).
    cameraColourCheck: servedCameraColourCheck(snap.cameraColourCheck),
    // The tester's result card, from the same snapshot (lib/test-result.ts).
    testResultPicker: servedTestResultPicker(snap.testResultPicker),
  };

  return (
    <PhoneCaptureRunContext.Provider value={handBack}>
    <VerificationProvider initialRestore={phoneRestore ?? undefined}>
      <HostedLifecycle onStart={onStart} onStepChange={onStepChange} />
      <VerificationConfigProvider
        apiKey={`${HANDOFF_TOKEN_PREFIX}${token}`}
        apiOverride={api}
        serverConfigOverride={serverConfigOverride}
        hostedMode={!embedded}
        onClose={onClose}
        onSubmit={onSubmit}
        onResult={onResult}
        onError={onError}
        hostedToken={token}
        subjectType={snap.subjectType as SubjectType | undefined}
        scope={snap.scope as import('../lib/scope').WorkflowScope | undefined}
        business={snap.business as WorkflowBusinessConfig | undefined}
        applicantWorkflowId={leg.applicantWorkflowId}
        // Business snapshots carry no top-level country — the registry country
        // stands in so the context never sees undefined. (`leg` = the snapshot
        // with the applicant workflow's capture keys overlaid, when mapped.)
        country={(placed.country ?? snap.business?.country) as AnyCountry}
        countries={placed.countries as Array<{ country: AnyCountry; idTypes?: AnyIdType[] }> | undefined}
        appCountry={placed.appCountry as AnyCountry | undefined}
        idTypes={leg.idTypes as AnyIdType[] | undefined}
        idSelectionLayout={leg.idSelectionLayout}
        // Deliberately from `snap`, not `leg`: multi-ID is KYC-only and the
        // applicant-leg overlay never carries it (one person, one check).
        multiId={snap.multiId}
        // A session a reviewer sent back walks only the ticked steps.
        resubmit={snap.resubmit ?? undefined}
        metadata={snap.metadata}
        userId={snap.userId}
        enableSelfie={leg.enableSelfie}
        enableDocumentCapture={leg.enableDocumentCapture}
        allowDocumentUpload={leg.allowDocumentUpload}
        allowDocumentScan={leg.allowDocumentScan}
        documentReview={leg.documentReview as boolean | undefined}
        documentAudio={leg.documentAudio as boolean | undefined}
        livenessAudio={leg.livenessAudio as boolean | undefined}
        enableLiveness={leg.enableLiveness}
        livenessMode={leg.livenessMode as 'gestures' | 'flash' | 'both' | 'passive' | undefined}
        flashSequenceLength={leg.flashSequenceLength as number | undefined}
        maxLivenessAttempts={leg.maxLivenessAttempts as number | false | undefined}
        livenessBrightScreen={leg.livenessBrightScreen as boolean | undefined}
        livenessGestureGuide={leg.livenessGestureGuide as boolean | undefined}
        livenessGestureSet={leg.livenessGestureSet as 'directions' | 'classic' | undefined}
        livenessDirectionCount={leg.livenessDirectionCount as number | undefined}
        selfieReview={leg.selfieReview as boolean | undefined}
        deviceIntelligence={snap.deviceIntelligence}
        deviceHandoff={snap.deviceHandoff}
        // The consent screen switch: off, the hosted flow opens on its first
        // real step (user report 2026-09-07: a re-authentication link with
        // consent off still opened on consent, because this list lacked it).
        consentStep={snap.consentStep}
        silentCapture={snap.silentCapture}
        biometric={snap.biometric}
        progressStyle={snap.progressStyle as ProgressStyle | undefined}
        requireMobileDevice={snap.requireMobileDevice}
        appearance={snap.appearance as VerificationAppearance | undefined}
        consent={snap.consent as VerificationConsentContent | undefined}
        success={snap.success as VerificationSuccessContent | undefined}
        texts={snap.texts}
        language={snap.language}
        languageSelector={snap.languageSelector}
        emailVerification={snap.emailVerification as EmailVerificationConfig | undefined}
        phoneVerification={snap.phoneVerification as PhoneVerificationConfig | undefined}
        questionnaire={snap.questionnaire as QuestionnaireConfig | undefined}
        bankAccount={snap.bankAccount as WorkflowBankAccountConfig | undefined}
        proofOfAddress={snap.proofOfAddress as ProofOfAddressConfig | undefined}
        supportingDocuments={snap.supportingDocuments as SupportingDocumentsConfig | undefined}
        addressCollection={snap.addressCollection as AddressCollectionConfig | undefined}
        nfc={leg.nfc as NfcConfig | undefined}
        userData={snap.userData}
        businessPrefill={snap.businessPrefill}
        assetsBasePath={snap.assetsBasePath}
      >
        {/* A hosted flow is ALREADY in a session — the token names it — but the
            reducer does not know that, and progress saving keys off the id. Without
            this seed every hosted applicant's work was dropped, and a refresh sent
            them back to the first step. It reads the flow's config (which
            countries a resumed session may restore), so it must sit inside the
            config provider: outside it, every hosted link crashed on load
            (incident 2026-11-23, @toden/react 4.4.0). */}
        <FlowLanguageRoot>
        <HostedSessionSync sessionId={bootstrap.sessionId} progress={phoneRestore ? undefined : bootstrap.progress} bootstrap={bootstrap} api={api} />
        <HostedFlowInner
          snapshot={carried}
          cameraNeeded={cameraNeeded}
          mobileOnly={snap.requireMobileDevice === true}
          handoffDisabled={snap.deviceHandoff === false}
          voiceGuidance={snap.voiceGuidance as VoiceGuidanceOption | undefined}
          // Business flows have no liveness step — never load the face model —
          // unless the workflow runs the applicant's own capture leg in-flow.
          enableLiveness={
            isBusiness && snap.business?.applicant?.verification !== true
              ? false
              : leg.enableLiveness
          }
          showThemeToggle={snap.showThemeToggle}
          fullScreen={snap.fullScreen}
          embedded={embedded}
          onClose={onClose}
        />
        </FlowLanguageRoot>
      </VerificationConfigProvider>
    </VerificationProvider>
    </PhoneCaptureRunContext.Provider>
  );
}

