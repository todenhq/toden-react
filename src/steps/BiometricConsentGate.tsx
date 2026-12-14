'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from '../components/icons';
import { useVerificationContext } from '../context/VerificationContext';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { defaultText, useFlowLanguage, useText } from '../i18n';
import {
  BIOMETRIC_CONSENT_KEYS,
  BIOMETRIC_CONSENT_TEXT_VERSION,
  biometricConsentCopy,
  biometricConsentStepOf,
  consentDocumentOf,
  consentLocale,
  type BiometricConsentCheck,
} from '../lib/biometric-consent';
import {
  agreeToBiometricConsent,
  checkBiometricConsent,
  hasAgreedInFlow,
  rememberAgreedInFlow,
} from '../lib/biometric-consent-flow';
import type { SessionDeclined } from '../lib/session-declined';
import { BiometricConsentScreen } from './BiometricConsentScreen';

type Phase = 'checking' | 'ask' | 'clear';

/**
 * Stands in front of the flow's first face capture (the liveness step, which
 * is also the selfie when the liveness check is off), embedded and hosted
 * alike. On mount it asks the server whether this session must collect
 * biometric consent; the camera mounts only once the answer is no (or no
 * answer came), or once the person has agreed and the server has recorded it.
 * Resumed sessions pass through here too. lib/biometric-consent-flow.ts holds
 * the outcomes.
 */
export function BiometricConsentGate({ children }: { children: React.ReactNode }) {
  const { state, dispatch } = useVerificationContext();
  const config = useVerificationConfig();
  const t = useText();
  const { code: flowLanguage } = useFlowLanguage();
  const { api } = config;
  const { sessionId } = state;
  const step = biometricConsentStepOf(config);
  // The reducer's dispatch lives as long as the flow: the agreement is remembered against it.
  const flow = dispatch;

  const [phase, setPhase] = useState<Phase>(() => (hasAgreedInFlow(flow, sessionId) ? 'clear' : 'checking'));
  const [check, setCheck] = useState<BiometricConsentCheck | null>(null);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const markDeclined = useCallback(
    (declined: SessionDeclined) => dispatch({ type: 'SET_SESSION_DECLINED', payload: declined }),
    [dispatch],
  );

  // Read when the check is sent, not watched: the ID is captured by then.
  const document = consentDocumentOf({
    country: state.selectedCountry ?? config.country,
    idType: state.selectedIdType,
    front: state.mediaIds.documentFront,
    back: state.mediaIds.documentBack,
  });
  const documentRef = useRef(document);
  documentRef.current = document;

  useEffect(() => {
    if (phase !== 'checking') return;
    let live = true;
    const doc = documentRef.current;
    void checkBiometricConsent(
      { ...(sessionId ? { sessionId } : {}), step, ...(doc ? { document: doc } : {}) },
      { check: (body, signal) => api.biometricConsentCheck(body, signal), markDeclined },
    ).then((outcome) => {
      if (!live) return;
      if (outcome.kind === 'ask') {
        setCheck(outcome.check);
        setPhase('ask');
      } else if (outcome.kind === 'skip') {
        setPhase('clear');
      }
      // Declined: the modal swaps to its declined screen; nothing to do here.
    });
    return () => {
      live = false;
    };
  }, [phase, api, sessionId, step, markDeclined]);

  const copy = biometricConsentCopy(t, check?.retentionMonths);
  const agree = useCallback(async () => {
    if (sending || !check) return;
    setSending(true);
    setFailed(false);
    const english = biometricConsentCopy(defaultText, check.retentionMonths);
    const outcome = await agreeToBiometricConsent(
      {
        ...(sessionId ? { sessionId } : {}),
        textVersion: BIOMETRIC_CONSENT_TEXT_VERSION,
        text: copy.text,
        locale: consentLocale(flowLanguage, copy, english),
        step,
      },
      { agree: (body) => api.biometricConsentAgree(body), markDeclined },
    );
    if (!mounted.current) return;
    setSending(false);
    if (outcome === 'given') {
      rememberAgreedInFlow(flow, sessionId);
      setPhase('clear');
    } else if (outcome === 'failed') {
      setFailed(true);
    }
  }, [sending, check, sessionId, copy, flowLanguage, step, api, markDeclined, flow]);

  if (phase === 'clear') return <>{children}</>;
  if (phase === 'checking') {
    return (
      <div role="status" aria-label={t('common.loading')} className="flex justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden />
      </div>
    );
  }
  return (
    <BiometricConsentScreen
      copy={copy}
      policyUrl={check?.policyUrl ?? null}
      sending={sending}
      errorMessage={failed ? t(BIOMETRIC_CONSENT_KEYS.error) : null}
      onAgree={() => void agree()}
    />
  );
}
