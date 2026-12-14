'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyledQRCode } from './StyledQRCode';
import { MYAZA_QR_LOGO } from '../lib/qr-logo';
import { Check, Copy, Loader2, RefreshCcw, Smartphone } from './icons';
import { Button } from './ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from './ui/drawer';
import { ExpiryCountdown } from './ExpiryCountdown';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { useVerificationContext } from '../context/VerificationContext';
import { useDeviceHandoff } from '../hooks/useDeviceHandoff';
import { HANDOFF_TOKEN_PREFIX } from '../hosted/token';
import { useText } from '../i18n';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import { handoffLeaveErrorMessage } from '../lib/handoff-leave-error';
import { mayAskToReturnHandoff } from '../lib/handoff-return';
import { HandoffParentError } from '../lib/handoff-parent';
import { progressFromState } from '../lib/session-progress';
import { isBusinessFlow } from '../lib/business';
import { handBackFor, phoneCaptureDescriptionKey, type PhoneCaptureStep } from '../lib/phone-capture';
import type { HandoffSessionSnapshot } from '../services/api';
import { endPhoneSession, phoneSheetLocked, phoneSheetView } from '../lib/phone-capture-sheet';
import { PhoneInUseBody } from './PhoneInUseBody';

// How long the sheet takes to slide away before it unmounts.
const SHEET_EXIT_MS = 300;

/**
 * The computer's side of "Use your phone instead" (lib/phone-capture.ts): a
 * bottom sheet over the step, drawn as the phone's "Continue on another
 * device" sheet (MobileHandoffSheet; user, 2026-12-12), with the QR code, the
 * short code, when it expires and the link. On a computer it rises inside the
 * flow's window (DrawerContent). Dragging it down, Escape or Stay gives the
 * phone's session back and returns to the step. Lazy-loaded, so the QR code
 * library stays out of the flow until someone asks for it.
 *
 * The phone's session is the gate's (hooks/useDeviceHandoff.ts), bound to this
 * attempt after its progress is saved, so the phone opens on this step. When
 * the phone gives the flow back, its progress is restored here and the flow
 * moves on; when it finishes the verification, this flow reports the
 * submission once and closes, as the mobile sheet does.
 */
export default function PhoneCaptureSheet({
  step,
  onClosed,
  onEnded,
}: {
  step: PhoneCaptureStep;
  onClosed: () => void;
  /** The person ended the phone's session from here: the step says so as the sheet goes. */
  onEnded?: () => void;
}) {
  const config = useVerificationConfig();
  const { state, dispatch } = useVerificationContext();
  const t = useText();
  // Slides the sheet away, then unmounts it.
  const [open, setOpen] = useState(true);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeSheet = useCallback(() => {
    setOpen(false);
    if (closeTimer.current) return;
    closeTimer.current = setTimeout(onClosed, SHEET_EXIT_MS);
  }, [onClosed]);
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);
  const stateRef = useRef(state);
  stateRef.current = state;
  const hosted = config.apiKey.startsWith(HANDOFF_TOKEN_PREFIX);

  // The language this computer shows travels to the phone (user, 2026-12-11),
  // as the welcome gate's does: the phone page opens in it.
  const language = useFlowLanguage().code;
  const snapshot = useMemo<HandoffSessionSnapshot>(() => {
    const handBack = handBackFor(step)!;
    // Only for validation: a bound phone runs the attempt's own flow.
    return isBusinessFlow(config) && config.business
      ? { subjectType: 'business', business: config.business as HandoffSessionSnapshot['business'], handBack, language }
      : { country: (stateRef.current.selectedCountry ?? config.country) as string, handBack, language };
  }, [step, config, language]);

  // Saves where this flow is first, so the phone opens on this step. Stable:
  // the handoff mints again whenever this function changes.
  const ensureParent = useCallback(async (retry?: boolean): Promise<string | undefined> => {
    const id = hosted ? stateRef.current.sessionId : await config.ensureHandoffParent?.(retry);
    if (!id) throw new HandoffParentError();
    await config.api.saveProgress(id, progressFromState(stateRef.current));
    // A hosted page's token already names its attempt.
    return hosted ? undefined : id;
  }, [hosted, config.api, config.ensureHandoffParent]);

  const handoff = useDeviceHandoff(config.api, snapshot, true, {
    ensureParentSession: ensureParent,
    bearerIsParent: hosted,
  });

  // A language picked while the code is up mints a fresh one in that language.
  const regenerateHandoff = handoff.regenerate;
  const firstLanguage = useRef(language);
  useEffect(() => {
    if (language === firstLanguage.current) return;
    firstLanguage.current = language;
    regenerateHandoff();
  }, [language, regenerateHandoff]);

  const [copied, setCopied] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const settled = useRef(false);

  // The phone gave the flow back: carry on from its progress, here, at once.
  useEffect(() => {
    if (handoff.phase !== 'returned' || !handoff.returned || settled.current) return;
    settled.current = true;
    dispatch({
      type: 'RESTORE_PROGRESS',
      payload: handoff.returned,
      flow: { bankAccount: config.bankAccount, business: isBusinessFlow(config) },
    });
    closeSheet();
  }, [handoff.phase, handoff.returned, dispatch, config, closeSheet]);

  // The phone finished the verification: report it once, then close the flow.
  useEffect(() => {
    if (handoff.phase !== 'submitted' || !handoff.verificationId || settled.current) return;
    settled.current = true;
    config.onSubmit?.({
      verificationId: handoff.verificationId,
      status: 'pending',
      metadata: { ...(config.metadata ?? {}) },
      submittedAt: new Date().toISOString(),
    });
  }, [handoff.phase, handoff.verificationId, config]);

  // Declined on the phone, and this flow with it: the modal shows why.
  useEffect(() => {
    if (handoff.phase === 'declined' && handoff.declined) {
      dispatch({ type: 'SET_SESSION_DECLINED', payload: handoff.declined });
      closeSheet();
    }
  }, [handoff.phase, handoff.declined, dispatch, closeSheet]);

  // "Use this computer instead" while the phone has it: asked first, then the
  // phone's session is ended for real (lib/phone-capture-sheet.ts).
  const [confirming, setConfirming] = useState(false);
  const [ending, setEnding] = useState(false);
  const [endError, setEndError] = useState<string | null>(null);
  const endPhone = async () => {
    if (ending) return;
    setEnding(true);
    setEndError(null);
    const outcome = await endPhoneSession(handoff.release, t);
    setEnding(false);
    if (outcome.ended) {
      onEnded?.();
      closeSheet();
    } else {
      setEndError(outcome.error);
    }
  };

  const nothingToReturn = (handoff.phase === 'error' && !handoff.unresolved) || handoff.phase === 'expired';
  const finished = handoff.phase === 'submitted';
  const returnBlocked = !nothingToReturn && (leaving || !mayAskToReturnHandoff(handoff.sessionId, handoff.phase));

  // Staying gives the phone's session back first, as the gate's "Continue on
  // this device" does: the QR moved this verification to it.
  const stay = async () => {
    if (finished) { dispatch({ type: 'CLOSE_MODAL' }); return; }
    if (nothingToReturn) { closeSheet(); return; }
    if (returnBlocked) return;
    setLeaving(true);
    setLeaveError(null);
    try {
      if (await handoff.release()) closeSheet();
      else setLeaveError(t('handoff.leave.unresolved'));
    } catch (error) {
      setLeaveError(handoffLeaveErrorMessage(error, true, t));
    } finally {
      setLeaving(false);
    }
  };

  const copyLink = () => {
    if (!handoff.url) return;
    navigator.clipboard?.writeText(handoff.url).then(
      () => { setCopied(true); setTimeout(() => setCopied(false), 2000); },
      () => { /* the link stays on screen to copy by hand */ },
    );
  };

  // While the phone has it open, the sheet shows the phone at work and is
  // locked; the one way out asks first (lib/phone-capture-sheet.ts).
  const view = phoneSheetView(handoff.phase, confirming);
  const locked = phoneSheetLocked(view);
  const live = handoff.phase === 'creating' || handoff.phase === 'waiting';
  const dismissBlocked = locked || finished || (!nothingToReturn && returnBlocked);
  // The gate's title (user, 2026-12-11), so both phone views read alike.
  const title = t(finished ? 'handoff.completed.title' : 'handoff.gate.title');
  const description = finished
    ? t('handoff.completed.description')
    : t(phoneCaptureDescriptionKey(step));

  return (
    <Drawer
      open={open}
      direction="bottom"
      shouldScaleBackground={false}
      dismissible={!dismissBlocked}
      onOpenChange={(next) => { if (!next && !locked) void stay(); }}
    >
      <DrawerContent
        direction="bottom"
        className="max-h-[92%] sm:mx-auto sm:max-w-md"
        data-phone-capture-sheet=""
        data-view={view}
        // Locked while the phone works: Escape and a tap outside do nothing.
        onEscapeKeyDown={locked ? (event) => event.preventDefault() : undefined}
        onPointerDownOutside={locked ? (event) => event.preventDefault() : undefined}
        onInteractOutside={locked ? (event) => event.preventDefault() : undefined}
      >
        {/* The phone taking over, announced when it happens: the views swap
            under it, so the region that speaks lives here. */}
        <p className="sr-only" aria-live="polite">
          {view === 'inUse' ? `${t('handoff.capture.inUse.title')}. ${t('handoff.capture.inUse.description')}` : ''}
        </p>
        {view === 'inUse' || view === 'confirm' ? (
          <PhoneInUseBody
            confirming={view === 'confirm'}
            ending={ending}
            error={endError}
            onAskToEnd={() => { setEndError(null); setConfirming(true); }}
            onKeep={() => { setEndError(null); setConfirming(false); }}
            onEnd={() => void endPhone()}
          />
        ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center gap-5 overflow-y-auto overscroll-contain px-6 pb-8 pt-1">
          <div className="flex flex-col items-center gap-1.5 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10">
              <Smartphone className="h-5 w-5 text-primary" aria-hidden />
            </div>
            <DrawerTitle className="font-heading text-lg">{title}</DrawerTitle>
            <DrawerDescription className="max-w-[280px] text-xs leading-relaxed">{description}</DrawerDescription>
          </div>

          {live && (
            <div className="flex h-56 w-56 items-center justify-center rounded-2xl border border-border bg-white p-1.5">
              {handoff.url
                ? <StyledQRCode value={handoff.url} size={216} logo={MYAZA_QR_LOGO} />
                : <Loader2 className="h-7 w-7 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden />}
            </div>
          )}

          {live && handoff.code && (
            <div className="flex flex-col items-center gap-2">
              <span className="text-[10px] uppercase tracking-widest text-muted-foreground">{t('handoff.codeLabel')}</span>
              <span className="font-heading text-lg font-semibold tracking-[0.22em]">{handoff.code}</span>
              {handoff.expiresAt && (
                <ExpiryCountdown
                  expiresAt={handoff.expiresAt}
                  expiredLabel={t('handoff.expired.title')}
                  className="text-xs tabular-nums text-muted-foreground"
                />
              )}
              <Button size="sm" variant="outline" className="gap-1.5" onClick={copyLink}>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? t('handoff.gate.linkCopied') : t('handoff.copyLink')}
              </Button>
            </div>
          )}

          {/* What the phone is doing, announced as it changes. */}
          <p aria-live="polite" className="flex items-center gap-1.5 text-center text-xs text-muted-foreground empty:hidden">
            {handoff.phase === 'waiting' && t('handoff.capture.waiting')}
            {handoff.phase === 'expired' && t('handoff.expired.description')}
            {handoff.phase === 'error' && t('handoff.linkFailed.description')}
          </p>

          {(handoff.phase === 'expired' || handoff.phase === 'error') && (
            <Button size="sm" variant="outline" className="gap-2" onClick={handoff.regenerate}>
              <RefreshCcw className="h-3.5 w-3.5" aria-hidden />
              {t(handoff.phase === 'expired' ? 'handoff.regenerate' : 'common.tryAgain')}
            </Button>
          )}

          {/* A hosted page has nothing to close back to once the phone finished. */}
          {!(finished && hosted) && (
            <Button
              variant={finished ? 'default' : 'ghost'}
              size="sm"
              className={finished ? 'w-full' : 'w-full text-muted-foreground'}
              onClick={() => void stay()}
              disabled={!finished && returnBlocked}
            >
              {leaving && <Loader2 className="me-2 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden />}
              {finished ? t('common.done') : leaving ? t('handoff.leaving') : t('handoff.capture.stay')}
            </Button>
          )}
          {leaveError && <p role="alert" className="text-center text-xs text-destructive">{leaveError}</p>}
        </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
