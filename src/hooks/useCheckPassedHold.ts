'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

// ─── A passed check holds its tick before the flow moves on ─────────────────
//
// "Checking your {document}" and "Checking your selfie" used to cut straight
// to the next step the moment the server said yes, so the person never saw
// that the check had passed. Now the loader turns into a green tick that draws
// itself, the tick stays for the hold below, and only then does the flow move
// on. The hold is the same under reduced motion (the tick is shown finished,
// without the draw), so the person still sees it. A failed check never comes
// here: it keeps the review, as before. Mirrors React Native's
// useCheckPassedHold and Flutter's CheckPassedHold.

/** How long the tick stays: a pause long enough for the person to take in
 *  that the check passed before the flow moves on (user, 2026-12-11: 800ms
 *  went by before anyone could read it). */
export const CHECK_PASSED_HOLD_MS = 1600;

/** Runs `next` once the hold is over. Returns a cancel for an unmount in the middle. */
export function afterCheckPassedHold(next: () => void, ms: number = CHECK_PASSED_HOLD_MS): () => void {
  const timer = setTimeout(next, ms);
  return () => clearTimeout(timer);
}

export interface CheckPassedHold {
  /** True while the tick is on screen. */
  passed: boolean;
  /** Shows the tick, then runs `next` after the hold. */
  pass: (next: () => void) => void;
}

export function useCheckPassedHold(): CheckPassedHold {
  const [passed, setPassed] = useState(false);
  const cancelRef = useRef<(() => void) | null>(null);
  // A step that goes away in the middle of the hold does not move on.
  useEffect(() => () => cancelRef.current?.(), []);
  const pass = useCallback((next: () => void) => {
    cancelRef.current?.();
    setPassed(true);
    cancelRef.current = afterCheckPassedHold(() => {
      cancelRef.current = null;
      setPassed(false);
      next();
    });
  }, []);
  return { passed, pass };
}
