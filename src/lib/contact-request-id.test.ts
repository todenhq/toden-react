import { describe, expect, it } from 'vitest';
import { describeInMonorepo } from '../__tests__/monorepo';
import { answerOf, VECTORS } from '../__tests__/contact-engine-vectors';
import { CLIENT_REQUEST_ID_PATTERN, isClientRequestId, keptRequestId, KEPT_REQUEST_ID_MS, newClientRequestId } from './contact-request-id';
import { engineStep, initialEngineState } from './contact-engine-state';
import { engineView } from './contact-engine-view';

describeInMonorepo('clientRequestId: shared pattern', () => {
  it('is the shared pattern', () => {
    expect(CLIENT_REQUEST_ID_PATTERN.source).toBe(VECTORS.requestId.pattern);
  });

  it('keeps an unanswered id for the shared time', () => {
    expect(KEPT_REQUEST_ID_MS).toBe(VECTORS.constants.keptRequestIdMs);
  });

  it.each(VECTORS.requestId.valid)('accepts %s', (id) => expect(isClientRequestId(id)).toBe(true));
  it.each(VECTORS.requestId.invalid)('refuses %s', (id) => expect(isClientRequestId(id)).toBe(false));
});

describe('clientRequestId', () => {
  it('mints ids that always fit', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newClientRequestId()));
    expect(ids.size).toBe(1000);
    for (const id of ids) expect(isClientRequestId(id)).toBe(true);
  });

  it('mints again when a mint does not fit', () => {
    const mints = ['bad id', 'abcd1234-ok'];
    expect(newClientRequestId(() => mints.shift() ?? 'zzzzzzzz')).toBe('abcd1234-ok');
  });

  it('is kept while Core has not answered and ended by any answer', () => {
    const ctx = { previewMode: false };
    const t0 = 1_000;
    const sent = engineStep(initialEngineState, {
      type: 'sendAnswered',
      answer: answerOf({ status: 200, headers: {}, body: { challengeId: 'c1', delivery: { status: 'failed', sendCount: 1 } } }, t0),
    }, ctx).state;
    const id = newClientRequestId();
    const started = engineStep(sent, { type: 'resendStarted', requestId: id }, ctx).state;
    const first = engineStep(started, { type: 'resendAnswered', answer: answerOf(null, t0), attempt: 1 }, ctx);
    expect([first.requestId, first.effect, first.state.pendingRequestId]).toEqual(['keep', 'retrySameRequest', id]);
    const second = engineStep(first.state, { type: 'resendAnswered', answer: answerOf(null, t0 + 1000), attempt: 2 }, ctx);
    expect([second.requestId, second.state.pendingRequestId]).toEqual(['keep', id]);
    expect(engineView(second.state, { nowMs: t0 + 1000 }).resendTap).toBe('resendSameId');
    const ok = answerOf({ status: 200, headers: {}, body: { challengeId: 'c1', delivery: { status: 'accepted', sendCount: 2 } } }, t0 + 2000);
    const answered = engineStep(second.state, { type: 'resendAnswered', answer: ok, attempt: 1 }, ctx);
    expect([answered.requestId, answered.state.pendingRequestId]).toEqual(['clear', null]);
  });
});

describe('keptRequestId', () => {
  const held = { ...initialEngineState, pendingRequestId: 'abcd1234-ok' };

  it('is null for an id with no stamp: that id is still in flight and has no 60 s limit (M5-SEC5-02)', () => {
    expect(keptRequestId({ ...held, pendingRequestIdAtMs: null }, 5_000)).toBeNull();
  });

  it('is the stamped id until the shared time is up, then null', () => {
    const stamped = { ...held, pendingRequestIdAtMs: 1_000 };
    expect(keptRequestId(stamped, 1_000 + KEPT_REQUEST_ID_MS - 1)).toBe('abcd1234-ok');
    expect(keptRequestId(stamped, 1_000 + KEPT_REQUEST_ID_MS)).toBeNull();
  });

  it('is null when there is no id', () => {
    expect(keptRequestId(initialEngineState, 0)).toBeNull();
  });
});
