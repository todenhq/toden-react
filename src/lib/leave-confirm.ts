import type { VerificationStep } from '../types/config';

/**
 * "Leave verification?" before the flow closes mid-verification
 * (components/LeaveConfirm.tsx). Every way of closing asks first: the header
 * X, a full-screen camera's own X, Escape and a click on the overlay. The same
 * rules as the React Native SDK's lib/leaveConfirm.ts and the Flutter SDK's
 * config/leave_confirm.dart.
 *
 * It does not ask when there is nothing to lose or nothing left to do:
 *  - the consent screen, the opening one, before anything is entered;
 *  - the submitted screen and its outcomes (finished);
 *  - a screen that ends the flow (the config error, a cancelled, declined or
 *    refused session), where the only way on is out;
 *  - the builder preview, which must never block the author;
 *  - `disableClose`, where nothing can close the flow in the first place.
 */
export function asksBeforeLeaving({
  step,
  ended,
  previewMode,
  disableClose,
}: {
  step: VerificationStep;
  /** A screen that ends the flow is up (config error, cancelled, declined, refused). */
  ended: boolean;
  previewMode?: boolean;
  disableClose?: boolean;
}): boolean {
  if (disableClose === true || previewMode === true || ended) return false;
  return step !== 'consent' && step !== 'submitted';
}

/** What a request to close does: ask first, close at once, or nothing. */
export type CloseRequest = 'ask' | 'leave' | 'ignore';

export function closeRequest({
  closable,
  asks,
  asking,
}: {
  /** Closing is offered at all (not `disableClose`, not the submitted step). */
  closable: boolean;
  /** asksBeforeLeaving for the screen on show. */
  asks: boolean;
  /** The question is already up: a second X or Escape changes nothing. */
  asking: boolean;
}): CloseRequest {
  if (!closable || asking) return 'ignore';
  return asks ? 'ask' : 'leave';
}

/**
 * Whether the person can come back to finish: an attempt session saves their
 * progress as they go and resumes it for the same user or device. No session
 * (a start that failed, the preview), nothing to come back to.
 */
export function progressResumable(sessionId: string | null | undefined): boolean {
  return typeof sessionId === 'string' && sessionId.length > 0;
}

/** The sheet's line on what happens to their progress. */
export function leaveDescriptionKey(resumable: boolean): string {
  return resumable ? 'general.leave.description' : 'general.leave.description.unsaved';
}


/**
 * A key pressed inside a question over the flow ("Leave verification?"), so a
 * screen's own window-level Escape (the photo camera's back) leaves it to the
 * question. Read off the composed path: inside the SDK's shadow frame the
 * window sees the event retargeted to the frame's host.
 */
export function fromAlertDialog(event: { composedPath?: () => EventTarget[] }): boolean {
  const path = event.composedPath?.() ?? [];
  return path.some(
    (node) => typeof (node as Element).getAttribute === 'function' && (node as Element).getAttribute('role') === 'alertdialog',
  );
}

/**
 * The host's onClose, once per opening of the flow. `take` answers whether
 * this close is the first since the flow opened; a close reported again
 * before the modal has gone (a second click on the X while it animates out)
 * is the same close and answers false. `reopen` arms it for the next opening.
 */
export function closeOnce(): { take: () => boolean; reopen: () => void } {
  let closed = false;
  return {
    take: () => {
      if (closed) return false;
      closed = true;
      return true;
    },
    reopen: () => {
      closed = false;
    },
  };
}
