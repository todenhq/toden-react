// ─── A refused repeat ───────────────────────────────────────────────────────
//
// A workflow can refuse a repeat for someone it has already verified (on by
// default in Live). The session start and `/verify` then answer
// `409 { error: 'already_verified' | 'verification_pending', message,
// verificationId, status }`, naming the verification that already exists.
//
// Nothing the applicant does in this run can change that, so, like a cancelled
// or declined session (lib/session-cancelled.ts, lib/session-declined.ts), it
// ends the flow on its own screen instead of walking the applicant through
// captures the server will refuse, or showing "Something went wrong".
//
// Duck-typed on `code` and `body`, so this module stays import-free.

/** Already approved on this workflow. */
export const ALREADY_VERIFIED_CODE = 'already_verified';

/** A verification on this workflow is still being checked. */
export const VERIFICATION_PENDING_CODE = 'verification_pending';

export type RepeatRefusalCode = typeof ALREADY_VERIFIED_CODE | typeof VERIFICATION_PENDING_CODE;

/** What the flow keeps about a refused repeat. */
export interface RepeatRefusal {
  code: RepeatRefusalCode;
  /** The server's own sentence, or null for the catalogue default. */
  message: string | null;
  /** The verification that already exists, for the app to show. */
  verificationId: string | null;
}

function codeOf(err: unknown): RepeatRefusalCode | null {
  if (err === null || typeof err !== 'object') return null;
  const code = (err as { code?: unknown }).code;
  return code === ALREADY_VERIFIED_CODE || code === VERIFICATION_PENDING_CODE ? code : null;
}

/** What a refused repeat tells the flow, or null for any other error. */
export function repeatRefusalFrom(err: unknown): RepeatRefusal | null {
  const code = codeOf(err);
  if (!code) return null;
  const raw = (err as { message?: unknown }).message;
  const message = typeof raw === 'string' && raw.trim() && raw.trim() !== code ? raw.trim() : null;
  const body = (err as { body?: unknown }).body;
  const id = body !== null && typeof body === 'object' ? (body as { verificationId?: unknown }).verificationId : undefined;
  return { code, message, verificationId: typeof id === 'string' && id.trim() ? id.trim() : null };
}

/** The still-being-checked track: received, being checked now, then the
 *  result. In lockstep with the RN and Flutter SDKs. */
export const PENDING_TRACK: ReadonlyArray<{ stage: string; title: string; caption: string }> = [
  { stage: 'Done', title: 'Details received', caption: 'We have everything we need from you.' },
  { stage: 'Now', title: 'Being checked', caption: 'This can take a little while.' },
  { stage: 'Next', title: "You'll hear back", caption: "We'll let you know the result." },
];

/** The catalogue keys for the refusal's title and description. */
export function repeatRefusalKeys(code: RepeatRefusalCode): { title: string; description: string } {
  return code === ALREADY_VERIFIED_CODE
    ? { title: 'general.alreadyVerified.title', description: 'general.alreadyVerified.description' }
    : { title: 'general.verificationPending.title', description: 'general.verificationPending.description' };
}
