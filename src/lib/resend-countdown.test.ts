import { describe, expect, it } from 'vitest';
import { describeInMonorepo } from '../__tests__/monorepo';
import { answerOf, VECTORS } from '../__tests__/contact-engine-vectors';
import { engineStep, initialEngineState } from './contact-engine-state';
import { engineView } from './contact-engine-view';
import {
  countdownLabel, countdownSeconds, offsetMs, parseHttpDate, remainingMs, RESEND_COOLDOWN_CAP_MS, retryAfterSeconds,
} from './resend-countdown';

const at = (iso: string) => Date.parse(iso);

describeInMonorepo('resend countdown: shared vectors', () => {
  it('uses the shared cap', () => {
    expect(VECTORS.constants.resendCooldownCapMs).toBe(RESEND_COOLDOWN_CAP_MS);
  });

  it.each(VECTORS.countdown.map((row) => [row.name, row] as const))('%s', (_name, row) => {
    const offset = offsetMs({ date: row.date, receivedAtMs: at(row.receivedAt) }) ?? 0;
    expect(offset).toBe(row.offsetMs);
    if (row.resendAvailableAt === null) {
      expect([row.seconds, row.label]).toEqual([null, null]);
      return;
    }
    const left = remainingMs(row.resendAvailableAt, at(row.now), offset, at(row.receivedAt) + RESEND_COOLDOWN_CAP_MS);
    const seconds = countdownSeconds(left);
    expect(seconds).toBe(row.seconds);
    expect(countdownLabel(seconds)).toBe(row.label);
  });

  it.each(VECTORS.retryAfter.map((row) => [String(row.raw), row] as const))('Retry-After %s', (_raw, row) => {
    expect(retryAfterSeconds(row.raw)).toBe(row.seconds);
  });
});

describe('resend countdown', () => {
  it('parses IMF-fixdate only', () => {
    expect(parseHttpDate('Tue, 17 Nov 2026 10:00:20 GMT')).toBe(at('2026-11-17T10:00:20.000Z'));
    expect(parseHttpDate('  Tue, 17 Nov 2026 10:00:20 GMT  ')).toBe(at('2026-11-17T10:00:20.000Z'));
    expect(parseHttpDate('Tuesday, 17-Nov-26 10:00:20 GMT')).toBeNull();
    expect(parseHttpDate('2026-11-17T10:00:20Z')).toBeNull();
    expect(parseHttpDate(null)).toBeNull();
  });

  it('labels minutes unpadded', () => {
    expect(countdownLabel(90)).toBe('1:30');
    expect(countdownLabel(0)).toBeNull();
  });

  const send = (resendAt: string, date: string | null) => ({
    status: 200,
    headers: date ? { date } : ({} as Record<string, string>),
    body: { challengeId: 'c1', delivery: { status: 'accepted', sendCount: 1, resendAvailableAt: resendAt } },
  });
  const ctx = { previewMode: false };
  const t0 = at('2026-11-17T10:00:00.000Z');

  it('a server behind the device counts down from its own clock, inside the cap', () => {
    const s = engineStep(initialEngineState, { type: 'sendAnswered', answer: answerOf(send('2026-11-17T09:59:30.000Z', 'Tue, 17 Nov 2026 09:59:00 GMT'), t0) }, ctx);
    expect(engineView(s.state, { nowMs: t0 + 10_000 }).resendSeconds).toBe(20);
  });

  it('a 429 resend_too_soon resets the time and always waits at least Retry-After', () => {
    const sent = engineStep(initialEngineState, { type: 'sendAnswered', answer: answerOf(send('2026-11-17T10:00:10.000Z', null), t0) }, ctx);
    const started = engineStep(sent.state, { type: 'resendStarted', requestId: 'req_00000001' }, ctx).state;
    const refused = answerOf({ status: 429, headers: {}, body: { error: 'resend_too_soon', resendAvailableAt: '2026-11-17T10:00:25.000Z' } }, t0 + 12_000);
    const view = engineView(engineStep(started, { type: 'resendAnswered', answer: refused, attempt: 1 }, ctx).state, { nowMs: t0 + 12_000 });
    expect([view.resend, view.resendSeconds]).toEqual(['countdown', 13]);
  });
});
