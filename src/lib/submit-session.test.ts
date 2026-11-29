import { describe, expect, it, vi } from 'vitest';
import { VerificationApiError } from '../services/api';
import { mapToVerificationError } from './errors';
import { SESSION_CANCELLED_CODE } from './session-cancelled';
import { sessionForSubmit } from './submit-session';

// A submission tries the session once more. The session starts when the flow
// opens and the flow carries on if that fails; a business application that
// verifies its applicant was then refused at the very last step (409
// applicant_session_required, user report 2026-11-28). Mirrors the Flutter
// SDK's submit_session_retry_test.dart.

const individual = { subjectType: 'individual' as const };
const businessWithApplicant = {
  subjectType: 'business' as const,
  business: { country: 'NG', applicant: { verification: true } },
};

/** The submission as SubmittedStep makes it: the session first, then /verify. */
async function submit(
  current: string | null,
  start: (() => Promise<string | null>) | undefined,
  config: Parameters<typeof sessionForSubmit>[2],
) {
  const verify = vi.fn(async (request: { sessionId?: string }) => request);
  const sessionId = await sessionForSubmit(current, start, config);
  await verify({ ...(sessionId ? { sessionId } : {}) });
  return verify;
}

describe('a submission and its session', () => {
  it('starts a session that failed when the flow opened before the submission names it', async () => {
    const start = vi.fn(async () => 'hs_retry');
    const verify = await submit(null, start, individual);
    expect(start).toHaveBeenCalledTimes(1);
    expect(verify).toHaveBeenCalledWith({ sessionId: 'hs_retry' });
  });

  it('says so plainly, and sends nothing, when a business application that verifies its applicant has no session', async () => {
    const start = vi.fn(async () => {
      throw new VerificationApiError('internal error', 500, 'internal_error');
    });
    const verify = vi.fn();
    const err = await sessionForSubmit(null, start, businessWithApplicant as never)
      .then(verify)
      .catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'session_unavailable' });
    expect(verify).not.toHaveBeenCalled();
    // The submission-error screen shows the reason in the person's words.
    expect(mapToVerificationError(err, 'verify')).toMatchObject({
      code: 'network_error',
      message: 'We could not start your verification. Check your connection and try again.',
    });
  });

  it('submits without a session, as before, when the flow does not need one', async () => {
    const verify = await submit(null, async () => null, individual);
    expect(verify).toHaveBeenCalledWith({});
  });

  it('asks nothing when the flow already has its session', async () => {
    const start = vi.fn(async () => 'hs_other');
    expect(await sessionForSubmit('hs_mount', start, businessWithApplicant as never)).toBe('hs_mount');
    expect(start).not.toHaveBeenCalled();
  });

  it('starts nothing, and refuses nothing, where no session is started from here', async () => {
    expect(await sessionForSubmit(null, undefined, businessWithApplicant as never)).toBeNull();
  });

  it('passes a cancelled session on, for the flow to end on its screen', async () => {
    const cancelled = new VerificationApiError('cancelled', 409, SESSION_CANCELLED_CODE);
    await expect(
      sessionForSubmit(null, async () => { throw cancelled; }, businessWithApplicant as never),
    ).rejects.toBe(cancelled);
  });
});
