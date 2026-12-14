import {
  POLL_INTERVAL_MS, WHATSAPP_WATCH_DELAYS_MS, browserTimers, createChallengePoller, type PollTick, type PollTimers,
} from './challenge-poller';
import type { EngineCopy } from './contact-engine-copy';
import { keptRequestId, newClientRequestId } from './contact-request-id';
import { engineGeneration, engineStep, initialEngineState, pollBudgetKey } from './contact-engine-state';
import { createEngineLeaves } from './contact-engine-leaves';
import { watchesWhatsapp } from './contact-engine-store';
import { engineView } from './contact-engine-view';
import { scheduleResendRetry, type ResendRetry } from './resend-retry';
import { createBearerHold } from './contact-engine-bearer';
import type { EngineAnswer, EngineContext, EngineEvent, EngineState, EngineStep } from './contact-engine-types';
import type { ContactResendBody } from '../services/contact-engine-api';

// ─── The phone code engine, bound to the api, timers and the step ───────────
//
// Plain code (no React), driven in tests with a stub api and a fake clock. It
// owns the reducer state, the bounded status poll, the resend tap (its id and
// the one automatic retry) and runs the reducer's effects through the step's
// callbacks. steps/useContactEngine.ts only subscribes React to it.

export { RESEND_RETRY_DELAY_MS } from './resend-retry';

export interface EngineDriverDeps {
  api: {
    contactResend(body: ContactResendBody): Promise<EngineAnswer>;
    contactChallengeStatus(challengeId: string, sessionId?: string, challengeToken?: string): Promise<EngineAnswer>;
  };
  sessionId(): string | undefined;
  ctx(): EngineContext;
  /** A send or check of the step is in flight. */
  isBusy(): boolean;
  /** Today's `/contact/send` in the same tap (fallback or fresh code): waits for a check, 15 s at most, runs once,
   * never refused by the gate; `stillWanted` is read just before it runs. False when it did not run. */
  sendFresh(stillWanted: () => boolean): Promise<unknown>;
  /** Ends the flow for a cancelled or declined session; true when it did. */
  endSession(err: unknown): boolean;
  clearCode(): void;
  focusCode(): void;
  /** Writes the step's one alert (null clears it). */
  setAlert(text: string | null): void;
  copy(): EngineCopy;
  timers?: PollTimers;
  now?: () => number;
}

export interface EngineSnapshot {
  state: EngineState;
  /** A resend request (or its automatic retry) is under way. */
  resending: boolean;
}

export function createContactEngineDriver(deps: EngineDriverDeps) {
  const timers = deps.timers ?? browserTimers;
  const now = deps.now ?? Date.now;
  let snapshot: EngineSnapshot = { state: initialEngineState, resending: false };
  let inFlight = false;
  let retry: ResendRetry | null = null;
  let attached = true;
  let focusNextSend = false;
  /** A sessionless code's bearer (4.9.0), memory only (lib/contact-engine-bearer.ts). */
  const bearer = createBearerHold();
  const listeners = new Set<() => void>();

  const publish = () => {
    snapshot = { state: snapshot.state, resending: resendUnderWay() };
    listeners.forEach((listener) => listener());
  };
  const reduce = (event: EngineEvent): EngineStep => {
    const next = engineStep(snapshot.state, event, deps.ctx());
    snapshot = { ...snapshot, state: next.state };
    if (event.type === 'sendAnswered') bearer.sendAnswered(event.answer, next.state);
    else bearer.follow(next.state);
    publish();
    return next;
  };
  const view = () => engineView(snapshot.state, { nowMs: now(), copy: deps.copy() });
  const resendUnderWay = (): boolean => inFlight || (retry?.pending() ?? false);
  const clearRetry = () => {
    retry?.cancel();
    retry = null;
  };
  const transport = (error: unknown): EngineAnswer => ({
    kind: 'transport', clock: { date: null, retryAfter: null, receivedAtMs: now() }, error,
  });
  const endedBy = (answer: EngineAnswer) => answer.kind === 'http' && answer.error !== null && deps.endSession(answer.error);

  async function tick(): Promise<PollTick> {
    if (!attached) return 'stop';
    if (deps.isBusy() || resendUnderWay()) return 'skip';
    const { state } = snapshot;
    if (state.mode !== 'engine' || state.challengeId === null) return 'stop';
    const challengeId = state.challengeId;
    const [generation, left] = [engineGeneration(state), leaves.count()];
    const token = bearer.tokenFor(challengeId);
    const answer = await deps.api.contactChallengeStatus(challengeId, deps.sessionId(), ...(token ? [token] : [])).catch(transport);
    // Out at a detach: dropped even after a re-attach, whose own chain polls (QA7-01).
    if (leaves.count() !== left || snapshot.state.challengeId !== challengeId || endedBy(answer)) return 'stop';
    return reduce({ type: 'statusAnswered', answer, generation }).poll === 'stop' ? 'stop' : 'continue';
  }

  // A WhatsApp code Core may still text instead is asked about with backoff, a minute in all.
  const intervalFor = (polled: number) =>
    watchesWhatsapp(snapshot.state) ? WHATSAPP_WATCH_DELAYS_MS[polled] ?? POLL_INTERVAL_MS : POLL_INTERVAL_MS;
  const poller = createChallengePoller({ tick, onExhausted: () => reduce({ type: 'pollExhausted' }), timers, intervalFor });
  /** A detach stops the poll; attach restarts it under the same key when still wanted (lib/contact-engine-leaves.ts). */
  const leaves = createEngineLeaves(poller);

  /** The reducer's outputs the step acts on, and the alert. */
  function follow(next: EngineStep): void {
    if (next.clearCode) deps.clearCode();
    if (next.poll === 'start') poller.start(pollBudgetKey(next.state));
    else if (next.poll === 'stop') poller.stop();
    if (next.effect === 'focusCode') deps.focusCode();
    deps.setAlert(view().errorText);
  }

  async function attempt(n: 1 | 2, requestId: string, challengeId: string, switchTo?: 'sms'): Promise<void> {
    inFlight = true;
    publish();
    const sessionId = deps.sessionId();
    const answer = await deps.api
      .contactResend({
        challengeId, ...(sessionId ? { sessionId } : {}), clientRequestId: requestId, ...(switchTo ? { switchTo } : {}),
        ...bearer.resendFields(challengeId, snapshot.state.codeLength),
      })
      .catch(transport);
    inFlight = false;
    publish();
    if (!attached || snapshot.state.challengeId !== challengeId) return;
    if (endedBy(answer)) return poller.stop(); // the session is over: no status call after it (QA8-04)
    const next = reduce({ type: 'resendAnswered', answer, attempt: n });
    follow(next);
    if (next.effect === 'retrySameRequest') {
      // Never beside a check: it waits for one, then gives up (lib/resend-retry.ts).
      retry = scheduleResendRetry({
        timers,
        now,
        checkOut: deps.isBusy,
        send: () => void attempt(2, requestId, challengeId, switchTo),
        drop: (atMs) => reduce({ type: 'retryDropped', atMs }),
      });
      publish();
    } else if (next.effect === 'fallbackSend' || next.effect === 'freshSend') {
      focusNextSend = true;
      if (next.effect === 'fallbackSend') deps.focusCode(); // the 4.5.0 panel's field, sent or not (A11Y-05)
      const stillWanted = () => attached && snapshot.state.challengeId === challengeId;
      if ((await deps.sendFresh(stillWanted)) === false) focusNextSend = false;
    }
  }

  return {
    getSnapshot: (): EngineSnapshot => snapshot,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** Reduces a `/contact/send` answer (the step already ended the session if it said so). */
    sendAnswered(answer: EngineAnswer): EngineStep {
      const before = snapshot.state;
      const next = reduce({ type: 'sendAnswered', answer });
      if (next.effect === 'endSession') poller.stop(); // no status call after the session ended (QA8-04)
      // An answer landing after unmount starts nothing (no poll, no focus).
      if (next.effect === 'endSession' || !attached) return next;
      if (next.state.challengeId !== before.challengeId && retry !== null) {
        // The retry was for the old challenge; publish again so `resending` does not stick.
        clearRetry();
        publish();
      }
      follow(next);
      // A new code replacing one on screen gets the focus; the first send does not.
      const replaced = before.mode === 'engine' || focusNextSend;
      if (next.clearCode && replaced && view().codeField === 'enabled') deps.focusCode();
      focusNextSend = false;
      return next;
    },

    /**
     * The resend tap (also the `resendNew` primary). Runs only when the view says it can.
     * `switchTo: 'sms'` is "Text me instead": the same challenge, its code by SMS.
     */
    async resend(switchTo?: 'sms'): Promise<void> {
      const { state } = snapshot;
      if (!attached || resendUnderWay() || deps.isBusy() || state.challengeId === null) return;
      const shown = view();
      if (shown.resend !== 'ready') return;
      // A switch is a new request, never a retry of an earlier same-channel one.
      const kept = shown.resendTap === 'resendSameId' && !switchTo ? keptRequestId(state, now()) : null;
      const requestId = kept ?? newClientRequestId();
      reduce({ type: 'resendStarted', requestId });
      deps.setAlert(null);
      await attempt(1, requestId, state.challengeId, switchTo);
    },

    /** A resend is in flight or waiting on its automatic retry: no send may start beside it. */
    resendUnderWay,

    /** A check of code `checkedEpoch` answered "used up"; an older code's answer changes nothing. */
    codeUsedUp(checkedEpoch?: number): void {
      reduce({ type: 'codeUsedUp', checkedEpoch });
    },

    attach(): void {
      attached = true;
      leaves.back(snapshot.state);
    },
    /** Unmount: stop the poll and the retry. Resend and status answers landing while detached are dropped (a send answer
     * is reduced but starts nothing); a status call out now is dropped even after attach, a resend is not. Retry: M5-SEC6-01. */
    detach(): void {
      attached = false;
      leaves.leave();
      clearRetry();
      if (snapshot.state.retryPending) reduce({ type: 'retryDropped', atMs: now() });
    },
  };
}

export type EngineDriver = ReturnType<typeof createContactEngineDriver>;
