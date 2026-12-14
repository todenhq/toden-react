import { answerOf, type VectorResponse } from './contact-engine-vectors';
import { createFakeClock } from './fake-clock';
import { defaultText } from '../i18n/translate';
import { createContactEngineDriver } from '../lib/contact-engine-driver';
import { engineView } from '../lib/contact-engine-view';
import type { ContactResendBody } from '../services/contact-engine-api';

// The phone code engine driver with a stub api answering from a script, a
// fake clock and the callbacks the step would pass. A script entry of `null`
// is a lost answer; `hold()` queues an answer the test releases by hand, to
// keep a request in flight.

export const T0 = Date.parse('2026-11-17T10:00:00.000Z');
export const at = (s: number) => T0 + s * 1000;

export const engineSend = (status: string, resendAt: string | null | undefined, challengeId = 'c1'): VectorResponse => ({
  status: 200,
  headers: {},
  body: {
    challengeId, expiresAt: '2026-11-17T10:10:00.000Z', deliveryChannel: 'sms', codeLength: 6,
    delivery: { status, sendCount: 1, ...(resendAt === undefined ? {} : { resendAvailableAt: resendAt }) },
  },
});

export const refusal = (status: number, body: Record<string, unknown>): VectorResponse => ({ status, headers: {}, body });

type Scripted = VectorResponse | null | Promise<VectorResponse | null>;

export function harness(opts: {
  busy?: () => boolean;
  sendFresh?: (stillWanted: () => boolean) => Promise<unknown>;
  endSession?: (err: unknown) => boolean;
  /** The flow's session; `null` for a sessionless step (default `s1`). */
  sessionId?: string | null;
} = {}) {
  const clock = createFakeClock(T0);
  const calls: string[] = [];
  const resendBodies: ContactResendBody[] = [];
  const resendScript: Scripted[] = [];
  const statusScript: Scripted[] = [];
  /** The bearer each status read carried (undefined: none). */
  const statusTokens: Array<string | undefined> = [];
  const alerts: Array<string | null> = [];
  let cleared = 0;
  let focused = 0;
  const reply = async (r: Scripted | undefined) => {
    const response = await r;
    if (response === null || response === undefined) throw new TypeError('Failed to fetch');
    return answerOf(response, clock.now());
  };
  const driver = createContactEngineDriver({
    api: {
      contactResend: (body) => {
        calls.push('resend');
        resendBodies.push(body);
        return reply(resendScript.shift());
      },
      contactChallengeStatus: (id, sessionId, challengeToken) => {
        calls.push(`status:${id}:${sessionId}`);
        statusTokens.push(challengeToken);
        return reply(statusScript.shift());
      },
    },
    sessionId: () => (opts.sessionId === undefined ? 's1' : opts.sessionId ?? undefined),
    ctx: () => ({ previewMode: false, contactChannel: 'phone' }),
    isBusy: opts.busy ?? (() => false),
    sendFresh: opts.sendFresh ?? (async () => {
      calls.push('send');
    }),
    endSession: opts.endSession ?? (() => false),
    clearCode: () => { cleared += 1; },
    focusCode: () => { focused += 1; },
    setAlert: (text) => { alerts.push(text); },
    copy: () => ({ t: defaultText }),
    timers: clock.timers,
    now: clock.now,
  });
  const send = (r: VectorResponse | null) => driver.sendAnswered(answerOf(r, clock.now()));
  const view = () => engineView(driver.getSnapshot().state, { nowMs: clock.now() });
  /** Queues a resend answer that stays in flight until `release` is called. */
  const hold = () => {
    let release: (r: VectorResponse | null) => void = () => undefined;
    resendScript.push(new Promise<VectorResponse | null>((resolve) => { release = resolve; }));
    return (r: VectorResponse | null) => release(r);
  };
  return {
    clock, calls, resendBodies, resendScript, statusScript, statusTokens, alerts, driver, send, view, hold,
    counts: () => ({ cleared, focused }),
  };
}
