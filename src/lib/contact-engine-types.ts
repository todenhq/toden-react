// ─── Phone code engine v2: the shapes the reducer, view and hook share ──────
//
// Core's engine (M5) answers `/contact/send` with a `delivery` object and adds
// `/contact/resend` and `GET /contact/challenges/:id`. An answer without
// `delivery` is today's behaviour (legacy mode), byte for byte, unless it is a
// sessionless send that carries `resendToken` (4.9.0), which opens the engine too. These types are
// the client's model of that conversation; the same semantics live in the React
// Native and Flutter SDKs and are pinned by
// `sdk-flutter/test/contact_engine_vectors.json`.

export type DeliveryStatus = 'pending' | 'accepted' | 'unknown' | 'failed';

/** Header values as received, before parsing. `receivedAtMs` is the LOCAL clock when the answer arrived. */
export interface EngineClock {
  date: string | null;
  retryAfter: string | null;
  receivedAtMs: number;
}

export type EngineBody = Record<string, unknown>;

/** One answer to one request: an HTTP answer (refusals included), or none at all. */
export type EngineAnswer =
  | { kind: 'http'; status: number; body: EngineBody | null; clock: EngineClock; error: unknown | null }
  | { kind: 'transport'; clock: EngineClock; error: unknown };

export type EngineEvent =
  | { type: 'sendAnswered'; answer: EngineAnswer }
  | { type: 'resendStarted'; requestId: string }
  | { type: 'resendAnswered'; answer: EngineAnswer; attempt: 1 | 2 }
  | { type: 'statusAnswered'; answer: EngineAnswer; generation: number }
  | { type: 'pollExhausted' }
  /** A check answered "used up"; `checkedEpoch` is the code it checked (absent: the current code). */
  | { type: 'codeUsedUp'; checkedEpoch?: number }
  /** The automatic retry did not run (a check of the step was in flight): the id is kept from `atMs`. */
  | { type: 'retryDropped'; atMs: number };

/** `resendAt`: a time, `null` (no further code can be sent) or `undefined` (absent: ready). */
export interface EngineDelivery {
  status: DeliveryStatus;
  sendCount: number | null;
  resendAt: string | null | undefined;
  /**
   * Why Core says the delivery failed for good (`delivery.reason`): today only
   * `sms_fallback_refused`, a WhatsApp code whose SMS fallback was refused. Null when absent.
   */
  reason?: string | null;
}

export type EngineBlock = null | 'limit' | 'paused' | 'destination' | 'gone';

export interface EngineError {
  key: string;
  serverMessage: string | null;
  /** Who owns the copy: the engine rules, or today's send describer. */
  source: 'engine' | 'legacy';
  /** A send limit with a known wait: local ms until another send (the words count down to it, lib/contact-rate-limit.ts). */
  waitUntilMs?: number | null;
}

export interface EngineState {
  mode: 'legacy' | 'engine';
  /**
   * A code sent with no session that Core handed a bearer for (4.9.0). The bearer itself never enters the
   * state: the driver holds it in memory for this challenge and sends it on resend and status calls.
   */
  sessionless: boolean;
  challengeId: string | null;
  expiresAt: string | null;
  codeLength: number | null;
  serverChannel: string | null;
  /** Core texted this WhatsApp code by itself (its SMS fallback), as a status poll showed. */
  smsFallback: boolean;
  delivery: EngineDelivery | null;
  offsetMs: number;
  /** Local ms past which the countdown never runs (receipt of the answer that named the time, plus 30 s). */
  capAtMs: number | null;
  block: EngineBlock;
  retryUntilMs: number;
  inProgress: boolean;
  retryPending: boolean;
  pollStopped: boolean;
  error: EngineError | null;
  needsFreshSend: boolean;
  pendingRequestId: string | null;
  /** Local ms at which a tap's id was kept for the next tap (null while its request is still under way). */
  pendingRequestIdAtMs: number | null;
  codeEpoch: number;
  /** 409 `send_in_progress` answers for the current code: each buys a fresh poll budget, at most 3 (round 4). */
  sendInProgressCount: number;
  usedUp: boolean;
  newCodeSeen: boolean;
  generation: number;
}

export type EngineEffect = 'none' | 'fallbackSend' | 'freshSend' | 'retrySameRequest' | 'endSession' | 'focusCode';
export type EnginePoll = 'start' | 'keep' | 'stop';

export interface EngineStep {
  state: EngineState;
  effect: EngineEffect;
  poll: EnginePoll;
  /** Empty the code field. */
  clearCode: boolean;
  requestId: 'clear' | 'keep' | 'none';
}

export interface EngineContext {
  /** The builder preview: never engine mode. */
  previewMode: boolean;
  contactChannel?: 'email' | 'phone';
  /** The phone step offers SMS (the served channels list it). Unset counts as offered. */
  smsOffered?: boolean;
}

export type ResendState = 'none' | 'legacy' | 'hidden' | 'busy' | 'countdown' | 'retryWait' | 'ready';
export type EnginePrimary = 'send' | 'verify' | 'sendNew' | 'resendNew';
export type ResendTap = 'legacySend' | 'resend' | 'resendSameId' | 'none';

export interface EngineView {
  mode: 'legacy' | 'engine';
  challengeId: string | null;
  channel: 'sms' | 'whatsapp' | 'requested';
  /** Core sent this WhatsApp code again by SMS by itself: no "Text me instead", one more line. */
  smsFallback: boolean;
  /**
   * "Text me instead" may show: not after Core texted the code by itself, and in engine
   * mode only while Core still allows another code for this challenge (a switch is a resend).
   */
  textInsteadOpen: boolean;
  delivery: DeliveryStatus | null;
  /**
   * The status line: only what the person must know (a code Core texted instead, a failure,
   * one that may still arrive, an expired code). Null on the happy path (owner, 2026-12-10).
   */
  statusKey: string | null;
  /** The code's expiry (Core's clock) has passed: the line says so and Resend is open. */
  expired: boolean;
  resend: ResendState;
  resendSeconds: number | null;
  resendNoteKey: string | null;
  resendTap: ResendTap;
  errorKey: string | null;
  errorText: string | null;
  /** Seconds left of a send limit's known wait: Send and the WhatsApp choice wait for it. Null without one. */
  errorWaitSeconds: number | null;
  primary: EnginePrimary;
  codeField: 'none' | 'enabled' | 'disabled';
  expiresAt: string | null;
  codeLength: number | null;
}

export const initialEngineState: EngineState = {
  mode: 'legacy',
  sessionless: false,
  challengeId: null,
  expiresAt: null,
  codeLength: null,
  serverChannel: null,
  smsFallback: false,
  delivery: null,
  offsetMs: 0,
  capAtMs: null,
  block: null,
  retryUntilMs: 0,
  inProgress: false,
  retryPending: false,
  pollStopped: false,
  error: null,
  needsFreshSend: false,
  pendingRequestId: null,
  pendingRequestIdAtMs: null,
  codeEpoch: 0,
  sendInProgressCount: 0,
  usedUp: false,
  newCodeSeen: false,
  generation: 0,
};
