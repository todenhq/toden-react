import { useEffect, useRef } from 'react';
import type { VerificationApi } from '../services/api';
import type { VerificationState } from '../context/types';
import { progressFromState, progressFingerprint, isUntouchedProgress } from '../lib/session-progress';
import { progressSaveStopsFlow, sessionEndAction, type SessionEndAction } from '../lib/session-cancelled';
import { onJourneyUrgent, type JourneyEventCode } from '../lib/step-log';

/** Typing shouldn't put a request on the wire per keystroke. */
const SAVE_DEBOUNCE_MS = 800;

/**
 * Persist flow progress to the session as the user advances.
 *
 * Best-effort by contract: a failed save costs some re-typing on resume, and must
 * never interrupt someone mid-verification. Nothing here surfaces an error.
 *
 * No-ops without a session (preview, hosted mounts, or a start that failed), and
 * skips writes when nothing worth saving has actually changed — otherwise idle
 * re-renders would put the same payload back repeatedly.
 *
 * The one failure that is NOT swallowed is a cancelled or declined session:
 * every later save and the submission would be refused too, so `onEnded`
 * receives the action that stops the flow (dispatch it).
 */
export function useSessionProgress(
  api: VerificationApi,
  state: VerificationState,
  onEnded?: (action: SessionEndAction) => void,
): void {
  const lastSaved = useRef<string | null>(null);
  const sessionId = state.sessionId;

  // Derived here rather than in the effect body so the fingerprint is the effect's
  // actual dependency — the state object identity changes on every render.
  const payload = sessionId && !state.sessionCancelled && !state.sessionDeclined && !state.sessionRepeat ? progressFromState(state) : null;
  const fingerprint = payload ? progressFingerprint(payload) : null;

  useEffect(() => {
    if (!sessionId || !payload || !fingerprint) return;
    if (fingerprint === lastSaved.current) return;
    // Nothing has happened yet. Writing this would restore them to the screen
    // they are already on, and would make an untouched link indistinguishable
    // from one somebody worked through.
    if (isUntouchedProgress(payload, state.openingStep)) return;
    // Submitting spends the session, and a spent session refuses every write
    // (409 handoff_session_used), so a save of the `submitted` step could only
    // ever fail: a returning applicant lands on the finished screen from the
    // summary, never on restored progress. It also kept a hosted page's
    // network tab full of refusals while the verdict poll was the thing to
    // read (user report 2026-09-08).
    if (payload.step === 'submitted') return;

    const id = setTimeout(() => {
      lastSaved.current = fingerprint;
      void api.saveProgress(sessionId, payload).catch((err: unknown) => {
        if (progressSaveStopsFlow(err)) {
          const ended = sessionEndAction(err);
          if (ended) onEnded?.(ended);
          return;
        }
        // Allow a later change to retry: a save that failed must not be
        // remembered as the last one that succeeded.
        lastSaved.current = null;
      });
    }, SAVE_DEBOUNCE_MS);

    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, sessionId, fingerprint]);

  // Saved at once, not on the debounce, when something on the journey says the
  // applicant may be about to leave (lib/step-log.ts recordJourneyEvent): a
  // refused camera, a failed upload, Close, the tab hidden or closing. With
  // keepalive, so the request outlives the page. Best-effort, as above.
  const latest = useRef({ api, state, onEnded });
  latest.current = { api, state, onEnded };
  useEffect(
    () =>
      onJourneyUrgent((code) => {
        const { api: currentApi, state: current, onEnded: ended } = latest.current;
        const urgent = urgentProgress(current, code);
        if (!urgent) return;
        void currentApi.saveProgress(urgent.sessionId, urgent.payload, { keepalive: true }).catch((err: unknown) => {
          if (!progressSaveStopsFlow(err)) return;
          const action = sessionEndAction(err);
          if (action) ended?.(action);
        });
      }),
    [],
  );
}

/**
 * PURE. The save an urgent journey event asks for, or null when there is none
 * to make: no session, a cancelled, declined or submitted one, or nothing done
 * yet. Pressing Close is the exception to the last: closing on the opening
 * screen is exactly what drop-off insights needs to see.
 */
export function urgentProgress(
  state: VerificationState,
  code: JourneyEventCode,
): { sessionId: string; payload: ReturnType<typeof progressFromState> } | null {
  if (!state.sessionId || state.sessionCancelled || state.sessionDeclined || state.sessionRepeat) return null;
  const payload = progressFromState(state);
  if (payload.step === 'submitted') return null;
  if (code !== 'flow_closed' && isUntouchedProgress(payload, state.openingStep)) return null;
  return { sessionId: state.sessionId, payload };
}
