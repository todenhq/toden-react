'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createContactEngineDriver } from '../lib/contact-engine-driver';
import { focusCodeField, type EngineCopy } from '../lib/contact-engine-copy';
import { focusTargetAfterResend } from '../lib/focus-handoff';
import { engineView, msUntilExpiry } from '../lib/contact-engine-view';
import type { EngineView, ResendState } from '../lib/contact-engine-types';
import type { VerificationApi } from '../services/api';
import { defaultText } from '../i18n/translate';
import { recordJourneyEvent } from '../lib/step-log';
import type { TextFn } from '../i18n/types';

// ─── The phone code engine in the contact step ──────────────────────────────
//
// Subscribes React to the engine driver (lib/contact-engine-driver.ts), which
// holds the state, the status poll and the resend tap. This hook adds what
// only a component can: a 1 s ticker while the resend control is waiting
// (re-reading the clock, never counting down a number), focus into the code
// field after a new code (inside the SDK's shadow root, through a ref), focus
// for a resend button that leaves the screen while focused (the code field,
// the primary button when the field is locked, or the step's heading when that
// button is disabled too), and the one-off announcements: "you can resend the
// code now" (or "send a new code" when that button is the only control), and
// the note that replaces the resend control.

export interface ContactEngineBindings {
  api: Pick<VerificationApi, 'contactResend' | 'contactChallengeStatus'>;
  sessionId?: string;
  previewMode: boolean;
  contactChannel: 'email' | 'phone';
  /** The phone step offers SMS: a refused WhatsApp notice then points to it. */
  smsOffered: boolean;
  /** A send or check of the step is in flight. */
  isBusy(): boolean;
  /** The step's `/contact/send` with the channel in use, after any check in flight (false when it did not run). */
  sendFresh(stillWanted: () => boolean): Promise<unknown>;
  endSession(err: unknown): boolean;
  clearCode(): void;
  setAlert(text: string | null): void;
  copy: EngineCopy;
}

const isWaiting = (resend: ResendState) => resend === 'countdown' || resend === 'retryWait';

/**
 * What the hidden polite announcer says, once, never on a rebuild: the ready
 * text when a wait ends, naming the control on screen (round 4, A11Y-01), or
 * a note when one replaces the resend control (round 4, A11Y-03). The two
 * never overlap: a note needs resend hidden, the ready text needs it ready.
 */
function useOneOffAnnouncement(view: EngineView, t: TextFn): string {
  const { resend, resendNoteKey: noteKey } = view;
  const previous = useRef({ resend, noteKey });
  const [said, setSaid] = useState('');
  const ready = t(view.primary === 'resendNew' ? 'contact.delivery.sendNewReady' : 'contact.delivery.resendReady');
  const note = noteKey ? t(noteKey) : '';
  useEffect(() => {
    const was = previous.current;
    previous.current = { resend, noteKey };
    if (noteKey && noteKey !== was.noteKey) setSaid(note);
    else if (isWaiting(was.resend) && resend === 'ready') setSaid(ready);
    else if (resend !== 'ready' && !noteKey) setSaid('');
  }, [resend, noteKey, ready, note]);
  return said;
}

export function useContactEngine(bindings: ContactEngineBindings) {
  const latest = useRef(bindings);
  latest.current = bindings;
  const codeAreaRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [, setFocusRequest] = useState(0);
  const focusPending = useRef(false);
  const [driver] = useState(() =>
    createContactEngineDriver({
      api: {
        contactResend: async (body) => {
          const answer = await latest.current.api.contactResend(body);
          // A new code out is the person asking again (drop-off insights, as a legacy resend).
          if (answer.kind === 'http' && answer.status >= 200 && answer.status < 300) {
            recordJourneyEvent('code_resent', latest.current.contactChannel);
          }
          return answer;
        },
        contactChallengeStatus: (id, sessionId, ...token) => latest.current.api.contactChallengeStatus(id, sessionId, ...token),
      },
      sessionId: () => latest.current.sessionId,
      ctx: () => ({
        previewMode: latest.current.previewMode,
        contactChannel: latest.current.contactChannel,
        smsOffered: latest.current.smsOffered,
      }),
      isBusy: () => latest.current.isBusy(),
      sendFresh: (stillWanted) => latest.current.sendFresh(stillWanted),
      endSession: (err) => latest.current.endSession(err),
      clearCode: () => latest.current.clearCode(),
      focusCode: () => {
        focusPending.current = true;
        setFocusRequest((n) => n + 1);
      },
      setAlert: (text) => latest.current.setAlert(text),
      copy: () => latest.current.copy,
    }),
  );
  // Attach on mount (again after a StrictMode remount); detach stops the poll and timers.
  useEffect(() => {
    driver.attach();
    return () => driver.detach();
  }, [driver]);
  const snapshot = useSyncExternalStore(driver.subscribe, driver.getSnapshot, driver.getSnapshot);

  const [, setTick] = useState(0);
  const view = engineView(snapshot.state, { nowMs: Date.now(), copy: bindings.copy });
  // The resend control's countdown, or a send limit's wait the alert counts down.
  const waiting = isWaiting(view.resend) || view.errorWaitSeconds !== null;
  useEffect(() => {
    if (!waiting) return undefined;
    const id = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [waiting]);
  // One render when the code expires, so its line shows with nothing else ticking.
  const untilExpiry = msUntilExpiry(snapshot.state, Date.now());
  const expiryDue = untilExpiry !== null && untilExpiry > 0 ? untilExpiry : null;
  useEffect(() => {
    if (expiryDue === null) return undefined;
    const id = window.setTimeout(() => setTick((n) => n + 1), expiryDue + 50);
    return () => window.clearTimeout(id);
    // Re-armed per code: the expiry moves only with a new code or a new clock offset.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.state.expiresAt, snapshot.state.offsetMs, snapshot.state.challengeId, expiryDue === null]);

  // After each commit, so a remounted or re-enabled field is there to take it. A
  // fallback or fresh send runs while the step counts it busy, so its field is
  // disabled until that send is done: the request waits for that (A11Y-05).
  useEffect(() => {
    if (focusPending.current && focusCodeField(codeAreaRef.current)) focusPending.current = false;
  });

  const t = bindings.copy.t ?? defaultText;
  const announcement = useOneOffAnnouncement(view, t);

  return {
    view,
    /** Engine mode with a challenge on screen: the engine panel renders. */
    engaged: view.mode === 'engine' && view.challengeId !== null,
    resending: snapshot.resending,
    /** Which code the screen shows: a resent code with the same status is announced again (M5R2-03). */
    codeEpoch: snapshot.state.codeEpoch,
    codeAreaRef,
    primaryRef,
    headingRef,
    onResendFocusLost: () => {
      // Read from the button as committed: a busy step renders it natively disabled (M5R2-07).
      const target = focusTargetAfterResend(view.codeField, primaryRef.current?.disabled !== true);
      if (target === 'code') focusCodeField(codeAreaRef.current);
      else (target === 'primary' ? primaryRef.current : headingRef.current)?.focus();
    },
    announcement,
    /** A resend is in flight or waiting on its retry; read live, not from the last render. */
    resendUnderWay: driver.resendUnderWay,
    /** The engine state now, not as of the last render (a check's answer reads it, round 4). */
    liveState: () => driver.getSnapshot().state,
    onSendAnswer: driver.sendAnswered,
    onResend: () => void driver.resend(),
    /** "Text me instead": `/contact/resend` with `switchTo: 'sms'`. */
    onTextInstead: () => void driver.resend('sms'),
    onCodeUsedUp: driver.codeUsedUp,
  };
}

export type ContactEngine = ReturnType<typeof useContactEngine>;
