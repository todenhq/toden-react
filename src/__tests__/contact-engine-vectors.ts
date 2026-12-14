import { VerificationApiError } from '../services/api';
import { engineGeneration, engineStep, initialEngineState } from '../lib/contact-engine-state';
import type { EngineAnswer, EngineContext, EngineState, EngineStep } from '../lib/contact-engine-types';
import { sharedVectors } from './monorepo';

// ─── The shared phone code engine vectors, and a runner for their rows ──────
//
// sdk-flutter/test/contact_engine_vectors.json is one table read by all three
// SDKs. A row's `after` chain is replayed first, each with its own call,
// response, attempt and receipt time; the view is then read at the last row's
// `now`. Outside the monorepo the file is absent and the suites skip.

export interface VectorResponse {
  status: number;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
}

export interface VectorRow {
  name: string;
  after?: string;
  call: 'send' | 'resend' | 'status' | 'pollExhausted' | 'usedUp' | 'retryDropped';
  response: VectorResponse | null;
  attempt?: 1 | 2;
  receivedAt?: string;
  now?: string;
  statusGeneration?: 'stale';
  /** A `usedUp` row: the code epoch the check checked (absent: the current code). */
  checkedEpoch?: number;
  context?: { contactChannel: 'email' | 'phone'; via: string; previewMode: boolean };
  expect: Record<string, unknown>;
}

export interface EngineVectors {
  defaults: { context: { contactChannel: 'email' | 'phone'; via: string; previewMode: boolean }; receivedAt: string; now: string; attempt: 1 | 2 };
  constants: {
    resendCooldownCapMs: number; rateLimitedWaitMs: number; catchAllWaitMs: number; defaultRetryAfterSeconds: number;
    resendRequestId: string; keptRequestIdMs?: number; retryBehindCheckMaxMs?: number;
    maxSendInProgressBudgets?: number;
    maxRateLimitWaitSeconds?: number;
    whatsappWatchDelaysMs?: number[];
  };
  rows: VectorRow[];
  countdown: Array<{ name: string; date: string | null; receivedAt: string; resendAvailableAt: string | null; now: string; offsetMs: number; seconds: number | null; label: string | null }>;
  retryAfter: Array<{ raw: string | null; seconds: number }>;
  messages: Array<{ name: string; key: string; serverMessage: string | null; texts: Record<string, Record<string, string>> | null; language: string; text: string }>;
  poller: {
    intervalMs: number;
    maxPolls: number;
    scenarios: Array<{
      name: string; ticks: Array<'continue' | 'stop' | 'skip'>; fetchAtMs: number[]; exhausted: boolean;
      unmountAtMs?: number; stopAtMs?: number; restartAtMs?: number; fetchDurationMs?: number;
      ticksAfterRestart?: Array<'continue' | 'stop' | 'skip'>;
      /** A restart for the same code keeps the poll count; a new code starts a fresh one. */
      restartFor?: 'newCode' | 'sameCode';
      exhaustedAtMs?: number[];
    }>;
  };
  requestId: { pattern: string; valid: string[]; invalid: string[] };
  texts: Record<string, string>;
  rateLimits: Array<{
    name: string; code: string; reason: string | null; retryAfterSeconds: number | null; retryAfter: string | null;
    channel: 'email' | 'phone'; key: string; waitSeconds: number | null;
  }>;
  waitPhrases: Array<{ seconds: number; key: string; count: number }>;
}

const EMPTY: EngineVectors = {
  defaults: { context: { contactChannel: 'phone', via: 'sms', previewMode: false }, receivedAt: '', now: '', attempt: 1 },
  constants: { resendCooldownCapMs: 0, rateLimitedWaitMs: 0, catchAllWaitMs: 0, defaultRetryAfterSeconds: 0, resendRequestId: '' },
  rows: [], countdown: [], retryAfter: [], messages: [],
  poller: { intervalMs: 0, maxPolls: 0, scenarios: [] },
  requestId: { pattern: '', valid: [], invalid: [] },
  texts: {},
  rateLimits: [],
  waitPhrases: [],
};

export const VECTORS = sharedVectors<EngineVectors>('sdk-flutter/test/contact_engine_vectors.json', EMPTY);

const header = (headers: Record<string, string>, name: string): string | null =>
  Object.entries(headers).find(([k]) => k.toLowerCase() === name)?.[1] ?? null;

/** The answer a response row stands for, with the error the api client would have thrown. */
export function answerOf(response: VectorResponse | null, receivedAtMs: number): EngineAnswer {
  if (response === null) {
    return { kind: 'transport', clock: { date: null, retryAfter: null, receivedAtMs }, error: new TypeError('Failed to fetch') };
  }
  const { status, body } = response;
  const clock = { date: header(response.headers, 'date'), retryAfter: header(response.headers, 'retry-after'), receivedAtMs };
  const error = status >= 200 && status < 300
    ? null
    : new VerificationApiError(
      String(body?.message ?? body?.error ?? 'Request failed'),
      status,
      typeof body?.error === 'string' ? body.error : undefined,
      body ?? {},
    );
  return { kind: 'http', status, body, clock, error };
}

function applyRow(state: EngineState, row: VectorRow): { step: EngineStep; answer: EngineAnswer } {
  const ctx: EngineContext = { ...VECTORS.defaults.context, ...row.context };
  const answer = answerOf(row.response, Date.parse(row.receivedAt ?? VECTORS.defaults.receivedAt));
  switch (row.call) {
    case 'send':
      return { step: engineStep(state, { type: 'sendAnswered', answer }, ctx), answer };
    case 'resend': {
      const attempt = row.attempt ?? VECTORS.defaults.attempt;
      const started = attempt === 1
        ? engineStep(state, { type: 'resendStarted', requestId: VECTORS.constants.resendRequestId }, ctx).state
        : state;
      return { step: engineStep(started, { type: 'resendAnswered', answer, attempt }, ctx), answer };
    }
    case 'status': {
      const generation = engineGeneration(state) - (row.statusGeneration === 'stale' ? 1 : 0);
      return { step: engineStep(state, { type: 'statusAnswered', answer, generation }, ctx), answer };
    }
    case 'pollExhausted':
      return { step: engineStep(state, { type: 'pollExhausted' }, ctx), answer };
    case 'usedUp': {
      const checked = row.checkedEpoch === undefined ? {} : { checkedEpoch: row.checkedEpoch };
      return { step: engineStep(state, { type: 'codeUsedUp', ...checked }, ctx), answer };
    }
    case 'retryDropped':
      // The automatic retry gave up behind a check at the row's receipt time.
      return { step: engineStep(state, { type: 'retryDropped', atMs: answer.clock.receivedAtMs }, ctx), answer };
  }
}

/** Replays a row's `after` chain and then the row; the last step, its answer and the row's `now`. */
export function runRow(row: VectorRow): { step: EngineStep; answer: EngineAnswer; nowMs: number } {
  const byName = new Map(VECTORS.rows.map((r) => [r.name, r]));
  const chain: VectorRow[] = [];
  for (let r: VectorRow | undefined = row; r; r = r.after ? byName.get(r.after) : undefined) chain.unshift(r);
  let state = initialEngineState;
  let last: { step: EngineStep; answer: EngineAnswer } | null = null;
  for (const r of chain) {
    last = applyRow(state, r);
    state = last.step.state;
  }
  return { ...last!, nowMs: Date.parse(row.now ?? VECTORS.defaults.now) };
}
