import { randomId } from './random-id';
import type { EngineState } from './contact-engine-types';

// ─── `clientRequestId` for `/contact/resend` ────────────────────────────────
//
// One id per tap on Resend. It is reused only when Core did not answer that
// tap (no HTTP answer, or a gateway's 5xx page), so a request that did reach
// Core is answered by Core's replay instead of a second message. Any answer
// from Core ends it (lib/contact-engine-resend.ts). A kept id is reused for
// 60 s at most, and dropped once Core has answered anything else about the
// challenge (a check that used the code up, a status answer): otherwise a
// later tap would get Core's replay of that old attempt, and the step would
// say a new code went out when none did (review M5-SEC-06).

export const CLIENT_REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

export const isClientRequestId = (value: unknown): value is string =>
  typeof value === 'string' && CLIENT_REQUEST_ID_PATTERN.test(value);

/** A v4 UUID (36 characters), minted again in the unlikely case it does not fit Core's pattern. */
export function newClientRequestId(mint: () => string = randomId): string {
  for (let i = 0; i < 3; i += 1) {
    const id = mint();
    if (isClientRequestId(id)) return id;
  }
  return randomId().replace(/[^A-Za-z0-9_-]/g, '');
}

/** How long a kept id (its tap's two attempts went unanswered) may be reused. */
export const KEPT_REQUEST_ID_MS = 60_000;

/** The id the next resend tap reuses, or null to mint one. */
export function keptRequestId(state: EngineState, nowMs: number): string | null {
  const at = state.pendingRequestIdAtMs;
  // No stamp: the id is still in flight (or its answer was dropped on a detach), never kept (M5-SEC5-02).
  if (at === null || nowMs - at >= KEPT_REQUEST_ID_MS) return null;
  return state.pendingRequestId;
}

/** The state without its kept id, or null when there is none to drop (an id still in flight stays). */
export function dropKeptRequestId(state: EngineState): EngineState | null {
  if (state.pendingRequestId === null || state.pendingRequestIdAtMs === null) return null;
  return { ...state, pendingRequestId: null, pendingRequestIdAtMs: null };
}
