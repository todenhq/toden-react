'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, Monitor, RefreshCcw } from '../components/icons';
import { Dialog, DialogContent, DialogDescription, DialogTitle, focusDialogItself } from '../components/ui/dialog';
import { Button } from '../components/ui/button';
import { PoweredBy } from '../components/PoweredBy';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { useVerificationContext } from '../context/VerificationContext';
import { buildThemeVars } from '../lib/theme';
import { useIsDark } from '../lib/use-is-dark';
import { progressFromState } from '../lib/session-progress';
import { isHandBackStep, phoneHandsBack, phoneSessionEnded, PHONE_END_POLL_MS } from '../lib/phone-capture';
import { useText } from '../i18n';
import { VerificationApiError, type PhoneCaptureHandBack, type VerificationApi } from '../services/api';

/**
 * Where the phone's hand-back stands: `kept` means the verification stays
 * here; `ended` means the computer took it back ("Use this computer
 * instead"), and this phone may do nothing more.
 */
export type PhoneHandBackPhase = 'idle' | 'sending' | 'done' | 'failed' | 'kept' | 'ended';

/** What the phone shows in place of the flow. */
export type PhoneHandBackScreenKind = Exclude<PhoneHandBackPhase, 'idle' | 'kept'>;

/** PURE. What the phone shows in place of the flow, or null to keep showing the flow. */
export function handBackScreen(leaving: boolean, phase: PhoneHandBackPhase): PhoneHandBackScreenKind | null {
  // Ended from the computer: final, whatever the flow was doing.
  if (phase === 'ended') return 'ended';
  if (!leaving || phase === 'kept') return null;
  return phase === 'idle' ? 'sending' : phase;
}

/**
 * The phone's end of "Use your phone instead" (lib/phone-capture.ts). Once the
 * flow leaves the steps the computer asked for, forwards or back, the next step is never shown
 * here: the progress goes back to the computer, and the phone says so. A
 * refusal (the phone did paid work) keeps the verification here, and the flow
 * simply carries on.
 */
export function usePhoneHandBack(handBack: PhoneCaptureHandBack | null, api: VerificationApi) {
  const { state } = useVerificationContext();
  const [reached, setReached] = useState(false);
  const [phase, setPhase] = useState<PhoneHandBackPhase>('idle');
  // Continue moves on (the computer takes the next step); Back from the
  // step's first screen is refused by the reducer and marks the lock backed
  // out (the computer stays on this step). Either way the phone gives it back.
  const leaving = phoneHandsBack(handBack, state.currentStep, reached) || state.phoneStepLock?.backedOut === true;

  useEffect(() => {
    if (!reached && isHandBackStep(handBack, state.currentStep)) setReached(true);
  }, [handBack, state.currentStep, reached]);

  const send = useCallback(() => {
    if (!state.sessionId) { setPhase('failed'); return; }
    setPhase('sending');
    api.handBackSession(state.sessionId, progressFromState(state)).then(
      () => setPhase('done'),
      (error: unknown) => {
        const code = error instanceof VerificationApiError ? error.code : undefined;
        setPhase(code === 'hand_back_refused' ? 'kept' : code === 'handoff_session_ended' ? 'ended' : 'failed');
      },
    );
  }, [api, state]);

  useEffect(() => {
    if (leaving && phase === 'idle') send();
  }, [leaving, phase, send]);

  // The computer can take the verification back while this phone has it
  // ("Use this computer instead"). This phone learns it from its own
  // session's lifecycle, read every few seconds and as soon as the page is
  // shown again (a phone put down and picked up), and then shows that it
  // ended. The server refuses anything it sends after that.
  const sessionId = state.sessionId;
  const over = phase === 'done' || phase === 'ended';
  useEffect(() => {
    if (!handBack || !sessionId || over) return undefined;
    let stopped = false;
    const check = () => {
      api.getHandoffSession(sessionId).then(
        (status) => { if (!stopped && phoneSessionEnded(status)) setPhase('ended'); },
        () => { /* a missed read is tried again on the next tick */ },
      );
    };
    const timer = setInterval(check, PHONE_END_POLL_MS);
    const onShown = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onShown);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onShown);
    };
  }, [handBack, sessionId, over, api]);

  return { screen: handBackScreen(leaving, phase), retry: send };
}

/** The title of each screen the phone shows in place of the flow. */
export const HAND_BACK_SCREEN_TITLES: Record<PhoneHandBackScreenKind, string> = {
  sending: 'handoff.capture.sending',
  done: 'handoff.capture.done.title',
  failed: 'handoff.capture.failed.title',
  ended: 'handoff.capture.ended.title',
};

/** Full screen, in the flow's own theme: sending, done ("go back to your computer"), failed, or ended from the computer. */
export function PhoneHandBackScreen({ screen, onRetry }: { screen: PhoneHandBackScreenKind; onRetry: () => void }) {
  const config = useVerificationConfig();
  const t = useText();
  const themeVars = buildThemeVars(config.appearance, useIsDark());
  const title = t(HAND_BACK_SCREEN_TITLES[screen]);

  return (
    <Dialog open>
      <DialogContent fullscreen className="verification-root" style={themeVars} onOpenAutoFocus={focusDialogItself}>
        <div className="flex h-full flex-col">
          <div
            aria-live="polite"
            className="flex flex-1 flex-col items-center justify-center gap-6 px-6 pb-8 pt-[calc(env(safe-area-inset-top)+2rem)] text-center animate-fade-in"
          >
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10">
              {screen === 'done' && <Check className="h-10 w-10 text-primary" aria-hidden />}
              {screen === 'sending' && <Loader2 className="h-9 w-9 animate-spin text-primary motion-reduce:animate-none" aria-hidden />}
              {screen === 'failed' && <RefreshCcw className="h-9 w-9 text-muted-foreground" aria-hidden />}
              {screen === 'ended' && <Monitor className="h-9 w-9 text-primary" aria-hidden />}
            </div>
            <div className="max-w-sm space-y-2">
              <DialogTitle className="font-heading text-xl font-semibold text-foreground">{title}</DialogTitle>
              <DialogDescription className="text-base text-muted-foreground">
                {screen === 'done' && t('handoff.capture.done.description')}
                {screen === 'failed' && t('handoff.capture.failed.description')}
                {screen === 'ended' && t('handoff.capture.ended.description')}
              </DialogDescription>
            </div>
            {screen === 'failed' && (
              <Button className="h-12 w-full max-w-sm" onClick={onRetry}>{t('common.tryAgain')}</Button>
            )}
          </div>
          <PoweredBy />
        </div>
      </DialogContent>
    </Dialog>
  );
}
