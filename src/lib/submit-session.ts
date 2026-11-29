// One more try at the attempt session before a submission names it.
//
// The session starts when the flow opens and the flow carries on if that fails
// (offline at open, a server error), so a submission could go out with no
// session: a business application that verifies its applicant is then refused,
// at the very last step, with words about a session the person never saw (409
// `applicant_session_required`, user report 2026-11-28). Mirrors the Flutter
// and React Native SDKs.

import { VerificationApiError } from '../services/api';
import type { SubjectType, WorkflowBusinessConfig } from '../types/business';
import type { WorkflowScope } from './scope';
import { isBusinessFlow } from './business';
import { hasApplicantVerification } from './business-application';
import { sessionEndAction } from './session-cancelled';

/** The refusal's code; lib/errors.ts gives it its words. */
export const SESSION_UNAVAILABLE = 'session_unavailable';

/**
 * The session id a submission names.
 *
 * With none yet, `start` is asked once more: it sets only the id, since the
 * person's entries since the flow opened are newer than any stored progress.
 * A cancelled, declined or refused-repeat answer is passed on, so the flow
 * ends on its terminal screen. Otherwise, where the flow cannot go on without
 * a session, one that still will not start is said plainly before anything is
 * sent; every other flow submits without one, as before. `start` is absent
 * where no session is started from here (a preview, a hosted page whose token
 * is the session).
 */
export async function sessionForSubmit(
  current: string | null,
  start: (() => Promise<string | null>) | undefined,
  config: { subjectType?: SubjectType; business?: WorkflowBusinessConfig; scope?: WorkflowScope | string },
): Promise<string | null> {
  if (current || !start) return current;
  try {
    const started = await start();
    if (started) return started;
  } catch (err) {
    if (sessionEndAction(err)) throw err;
  }
  if (isBusinessFlow(config) && hasApplicantVerification(config.business)) {
    throw new VerificationApiError(
      'We could not start your verification. Check your connection and try again.',
      0,
      SESSION_UNAVAILABLE,
    );
  }
  return null;
}
