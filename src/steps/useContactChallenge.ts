'use client';

import type React from 'react';
import { useEffect, useReducer, useRef, useState } from 'react';
import type { PhoneOtpChannel } from '../lib/contact-channels';
import { useText } from '../i18n';
import { stepAfterContactVerified } from './contact-recovery';
import { useVerificationContext } from '../context/VerificationContext';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { stepAfterContact } from '../lib/contact-steps';
import { isBusinessFlow } from '../lib/business';
import { codeIsUsedUp, describeCheckError, isWrongCode, sendErrorKey } from '../lib/contact-errors';
import { recordJourneyEvent } from '../lib/step-log';
import { sentCodeLength } from '../lib/contact-code-length';
import { sessionEndAction } from '../lib/session-cancelled';
import { answerFromSendBody, answerFromSendError } from '../services/contact-engine-api';
import { channelFromServer } from '../lib/contact-engine-answer';
import { contactCheckBody, contactSendBody } from '../lib/contact-request-bodies';
import { contactOrgName, smsFallbackOffered, whatsappConsent, type WhatsappNotice } from '../lib/whatsapp-optin';
import { createStepRequests } from '../lib/contact-step-requests';
import { checkFailureAction } from './contact-check-answer';
import { contactCodeReducer, initialContactCodeState } from './contact-code-state';
import { contactStepPrimary } from './contact-step-primary';
import { useContactEngine } from './useContactEngine';
import { useSendWait } from './useSendWait';
import { VERIFIED_BEAT_MS } from '../lib/contact-code-screen';

// ─── The contact step's code: send, check, and the engine ───────────────────
//
// The challenge on screen lives in the phone code engine's state for both
// modes: a legacy answer (no `delivery`) is kept exactly as 4.5.0 kept it, and
// an engine answer adds delivery, cooldown and resend. Every send answer, a
// success or a refusal, is reduced there; the step reads the challenge, its
// expiry and the code length back from the view. The request bodies and the
// legacy copy are unchanged. Sends and checks go through one gate
// (lib/contact-step-requests.ts): a send the person taps never starts beside
// another request of the step or beside a resend; the engine's own send waits
// for a check in flight, 15 s at most, and is dropped once the step is done
// with or that time is up (round 4, decision 3).

const DEFAULT_CODE_LENGTH = 6;
/** The refusals that ask for a text message instead of WhatsApp (lib/contact-engine-refusals.ts). */
const WHATSAPP_REFUSALS = ['contact.error.whatsappUnavailable', 'contact.error.whatsappNoticeRefused'];

export type { ContactStepPrimary } from './contact-step-primary';

export function useContactChallenge(opts: {
  channel: 'email' | 'phone';
  destination: string;
  via: PhoneOtpChannel;
  setVia: (via: PhoneOtpChannel) => void;
  /** The destination is good enough to send to. */
  canSend: boolean;
  /** The WhatsApp notice the step offers (its id goes with the opt-in), or null (lib/whatsapp-optin.ts). */
  notice?: WhatsappNotice | null;
}) {
  const { channel, destination, via, setVia, canSend, notice = null } = opts;
  const { state, dispatch } = useVerificationContext();
  const config = useVerificationConfig();
  const t = useText();
  const isEmail = channel === 'email';
  const stepConfig = isEmail ? config.emailVerification : config.phoneVerification;
  const configuredLength = Math.min(8, Math.max(4, stepConfig?.codeLength ?? DEFAULT_CODE_LENGTH));
  const maxAttempts = stepConfig?.maxAttempts;
  const alreadyVerified = isEmail ? state.contact.emailToken != null : state.contact.phoneToken != null;

  // The typed code, and whether the current code is used up (legacy mode's rule).
  const [{ code, usedUp }, codeDispatch] = useReducer(contactCodeReducer, initialContactCodeState);
  // The cells' tint after a check, and a count of wrong codes (each one shakes the cells once).
  const [codeTone, setCodeTone] = useState<'error' | 'success' | null>(null);
  const [wrongCount, setWrongCount] = useState(0);
  const setCode = (next: string) => {
    setCodeTone(null);
    codeDispatch({ type: 'typed', code: next });
  };
  // Verified here: the check shows for a beat, then the flow moves on (steps/ContactVerified.tsx).
  const [justVerified, setJustVerified] = useState(false);
  const beat = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (beat.current) clearTimeout(beat.current);
  }, []);
  const [busy, setBusy] = useState(false);
  const resendUnderWay = useRef<() => boolean>(() => false);
  const [requests] = useState(() =>
    createStepRequests({ engineBusy: () => resendUnderWay.current(), onBusyChange: setBusy }),
  );
  const [error, setError] = useState<string | null>(null);
  // The channel Core says carried the last code sent (`deliveryChannel`), either mode.
  const [sentChannel, setSentChannel] = useState<'sms' | 'whatsapp' | 'requested'>('requested');

  // Entered via submit recovery? Captured at mount: verifying clears the flag,
  // and Continue must still route back to 'submitted' afterwards.
  const expiredList = Array.isArray(state.contact.expired) ? state.contact.expired : [];
  const recovery = useRef(expiredList.includes(channel)).current;

  const advance = () =>
    dispatch({
      type: 'SET_STEP',
      payload: stepAfterContactVerified({
        recovery,
        expired: expiredList,
        channel,
        forward: stepAfterContact(
          { ...config, subjectTypeIsBusiness: isBusinessFlow(config) },
          isEmail ? 'email-verification' : 'phone-verification',
        ),
      }),
    });

  // Verified, or the session ended: no send the engine queued may follow.
  const closed = useRef(false);
  /** The session was cancelled or declined: the modal swaps to its screen. */
  const endSession = (err: unknown) => {
    const ended = sessionEndAction(err, channel);
    if (ended) {
      closed.current = true;
      dispatch(ended);
    }
    return ended !== null;
  };

  const orgName = contactOrgName(config.serverConfig?.branding?.companyName, config.appearance?.companyName);
  const sendRef = useRef<(switchTo?: PhoneOtpChannel, automatic?: boolean) => Promise<void>>(async () => undefined);
  // The engine wanted a fresh code while WhatsApp was the channel: consent is per send and only a
  // press gives it, so the choice shows again instead (lib/whatsapp-optin.ts).
  const [rechoose, setRechoose] = useState(false);
  const engine = useContactEngine({
    api: config.api,
    sessionId: state.sessionId ?? undefined,
    previewMode: config.previewMode === true,
    contactChannel: channel,
    smsOffered: smsFallbackOffered(config.phoneVerification),
    isBusy: requests.busy,
    sendFresh: (stillWanted) => requests.engineSend(() => sendRef.current(undefined, true), () => !closed.current && stillWanted()),
    endSession,
    clearCode: () => codeDispatch({ type: 'sent' }),
    setAlert: setError,
    copy: { t, texts: config.texts, language: config.language, vars: { orgName } },
  });
  resendUnderWay.current = engine.resendUnderWay;
  const { view, engaged } = engine;
  const sendWait = useSendWait(view, destination, setError);
  // The engine's latest word (a resend can change it), else the send's answer, else the one asked for.
  const deliveredBy: PhoneOtpChannel =
    engaged && view.channel !== 'requested' ? view.channel : sentChannel !== 'requested' ? sentChannel : via;
  const challengeId = view.challengeId;
  const codeLength = sentCodeLength(view.codeLength ?? undefined, configuredLength);

  /**
   * `switchTo` names the channel a button pressed: `'whatsapp'` only from a control labelled
   * "Send code on WhatsApp" (the main button with WhatsApp chosen, or the code screen's link),
   * the text Core records as shown.
   * `automatic`: the engine's own fresh send, which no press asked for.
   *
   * Only that press carries the WhatsApp opt-in (QA H3). Any other new code for a WhatsApp step
   * ("Send a new code", 4.5.0's "Resend code", the engine's own fresh send) shows the number,
   * its "Send the code by" row and the main button again rather than sending with a consent nobody gave; without a notice the code goes
   * by SMS. A resend of the code on screen (`/contact/resend`) sends no consent: Core keeps the
   * first one, and its resend body takes none.
   */
  const sendNow = async (switchTo?: PhoneOtpChannel, automatic = false) => {
    const pressedWhatsapp = switchTo === 'whatsapp' && !automatic;
    if (via === 'whatsapp' && notice && !pressedWhatsapp && switchTo !== 'sms') {
      setRechoose(true);
      return;
    }
    const sendVia = automatic && via === 'whatsapp' ? 'sms' : (switchTo ?? via);
    if (sendVia !== via) setVia(sendVia);
    setError(null);
    if (!automatic) setRechoose(false);
    // Consent is per send, with a fresh shownAt, and only from a press of "Send code on WhatsApp".
    const consent = isEmail || !pressedWhatsapp ? undefined : whatsappConsent(sendVia, notice, new Date());
    sendWait.sending(destination);
    try {
      const res = await config.api.contactSend(
        contactSendBody({ channel, destination, configuredLength, sessionId: state.sessionId, maxAttempts, via: sendVia, consent }),
      );
      // A code after an earlier one is a resend (drop-off insights).
      if (challengeId !== null) recordJourneyEvent('code_resent', channel);
      setSentChannel(channelFromServer((res as { deliveryChannel?: unknown }).deliveryChannel));
      engine.onSendAnswer(answerFromSendBody(res, Date.now()));
    } catch (err) {
      if (endSession(err)) return;
      // WhatsApp refused for this number or this notice: the row moves to SMS, as the refusal says.
      if (sendVia === 'whatsapp' && WHATSAPP_REFUSALS.includes(sendErrorKey(err)) && smsFallbackOffered(config.phoneVerification)) {
        setVia('sms');
      }
      engine.onSendAnswer(answerFromSendError(err, Date.now()));
    }
  };
  sendRef.current = sendNow;
  /**
   * The code panel's other-channel link. "Text me instead" resends the same challenge by SMS
   * (`/contact/resend` with `switchTo: 'sms'`); "Send code on WhatsApp" is a press, so a new
   * `/contact/send` with a fresh opt-in. Before the engine (4.5.0 Core) both are a new send.
   */
  const switchChannel = (to: PhoneOtpChannel) => {
    if (to === 'sms' && engaged) {
      setVia('sms');
      engine.onTextInstead();
      return;
    }
    void send(to);
  };
  /** A send the person tapped: refused while anything of the step is under way. */
  const send = (switchTo?: PhoneOtpChannel) => (sendWait.held ? Promise.resolve() : requests.send(() => sendNow(switchTo)));

  // In engine mode the field is locked by the engine (a used-up code unlocks
  // when a newer code is out); legacy keeps today's rule.
  const locked = engaged ? view.codeField !== 'enabled' : usedUp;

  const check = async (submitted?: string) => {
    const value = (submitted ?? code).trim();
    if (!challengeId || locked || value.length < 4) return;
    await requests.check(async () => {
      setError(null);
      // The code this check is about, read live: a resent code can land while it is out.
      const checkedEpoch = engine.liveState().codeEpoch;
      try {
        // The session lets the server bill this component on completion, which is
        // this call. Optional: without it the charge happens at submit.
        const res = await config.api.contactCheck(
          contactCheckBody({ challengeId, code: value, sessionId: state.sessionId, country: config.country }),
        );
        closed.current = true;
        setCodeTone('success');
        setJustVerified(true);
        dispatch({ type: 'SET_CONTACT_PROOF', payload: { channel, token: res.token, destination } });
        // The check is seen, never waited on: the flow moves on by itself after a beat.
        beat.current = setTimeout(advance, VERIFIED_BEAT_MS);
      } catch (err) {
        if (endSession(err)) return;
        if (isWrongCode(err) || codeIsUsedUp(err)) {
          recordJourneyEvent('code_invalid', channel);
          setCodeTone('error');
          setWrongCount((n) => n + 1);
        }
        const action = checkFailureAction(err, engine.liveState(), checkedEpoch);
        if (action === 'staleUsedUp') {
          // A newer code is out with fresh attempts: an empty, open field (contact-check-answer.ts).
          codeDispatch({ type: 'sent' });
          setError(t('contact.error.codeInvalid'));
          return;
        }
        codeDispatch({ type: 'checkFailed', error: err });
        if (action === 'engineUsedUp') {
          // The engine owns the lock now; the field is already empty.
          engine.onCodeUsedUp(checkedEpoch);
          codeDispatch({ type: 'sent' });
        }
        setError(describeCheckError(err, t));
      }
    });
  };

  // Change (the code screen's link back to the number or address): the entry screen again,
  // its Send as if no code were out, until a new send clears it.
  const editDestination = () => {
    setError(null);
    setCodeTone(null);
    codeDispatch({ type: 'sent' });
    setRechoose(true);
  };

  const { primary, canSubmit, label, waiting } = contactStepPrimary({
    alreadyVerified, engaged: engaged && !rechoose, enginePrimary: view.primary, codeSent: challengeId !== null && !rechoose, usedUp, busy,
    resending: engine.resending, typedLength: code.trim().length, canSend, resendReady: view.resend === 'ready',
    sendHeld: sendWait.held,
  });
  const onPrimary = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (primary === 'continue') advance();
    else if (primary === 'verify') void check();
    else if (primary === 'resendNew') engine.onResend();
    else void send();
  };

  return {
    sendWait, code, setCode, busy, error, recovery, alreadyVerified, advance, send, check, switchChannel, rechoose,
    codeTone, wrongCount, justVerified, editDestination,
    challengeId, expiresAt: view.expiresAt, codeLength, locked, engine, engaged, deliveredBy,
    primary, canSubmit, onPrimary, primaryLabel: label, primaryWaiting: waiting,
  };
}
