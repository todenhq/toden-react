import { describe, expect, it } from 'vitest';
import { answerOf } from '../__tests__/contact-engine-vectors';
import { at, engineSend, harness, refusal } from '../__tests__/engine-driver-harness';
import { defaultText } from '../i18n/translate';
import { describeSendError } from './contact-errors';

// The step's engine flows end to end, without a DOM: a stub api answering
// from a script, a fake clock, and the callbacks the step would pass
// (__tests__/engine-driver-harness.ts). The guards against overlapping
// requests and the poll budget are in contact-engine-driver-guards.test.ts.

describe('phone code engine driver', () => {
  it('flag-off parity: legacy answers never reach /contact/resend or /contact/challenges', async () => {
    const h = harness();
    // useSyncExternalStore needs one snapshot object until something changes.
    const first = h.driver.getSnapshot();
    expect(h.driver.getSnapshot()).toBe(first);
    h.send({ status: 200, headers: {}, body: { challengeId: 'c1', expiresAt: '2026-11-17T10:10:00.000Z', deliveryChannel: 'sms' } });
    expect([h.view().mode, h.view().resendTap, h.view().statusKey]).toEqual(['legacy', 'legacySend', null]);
    expect(h.driver.getSnapshot()).not.toBe(first);
    expect(h.driver.getSnapshot()).toBe(h.driver.getSnapshot());
    await h.driver.resend();
    const err = answerOf(refusal(429, { error: 'send_rate_limited' }), h.clock.now());
    h.driver.sendAnswered(err);
    await h.clock.advanceTo(at(120));
    expect(h.calls).toEqual([]);
    expect(h.alerts).toEqual([null, describeSendError(err.error, defaultText)]);
  });

  it('polls a pending code every 3 s, at most 10 times, then reads unknown', async () => {
    const h = harness();
    h.send(engineSend('pending', '2026-11-17T10:00:30.000Z'));
    for (let i = 0; i < 12; i += 1) h.statusScript.push(engineSend('pending', '2026-11-17T10:00:30.000Z'));
    await h.clock.advanceTo(at(120));
    expect(h.calls).toEqual(Array(10).fill('status:c1:s1'));
    expect(h.view().delivery).toBe('unknown');
  });

  it('skips polls while another request is in flight and stops on detach', async () => {
    let busy = true;
    const h = harness({ busy: () => busy });
    h.send(engineSend('pending', '2026-11-17T10:00:30.000Z'));
    h.statusScript.push(engineSend('pending', '2026-11-17T10:00:30.000Z'));
    await h.clock.advanceTo(at(7));
    expect(h.calls).toEqual([]);
    busy = false;
    await h.clock.advanceTo(at(10));
    h.driver.detach();
    await h.clock.advanceTo(at(60));
    expect(h.calls).toEqual(['status:c1:s1']);
  });

  it('starts nothing for a send answer that lands after unmount', async () => {
    const h = harness();
    h.driver.detach();
    h.send(engineSend('pending', '2026-11-17T10:00:30.000Z'));
    await h.clock.advanceTo(at(60));
    expect([h.calls, h.clock.pending(), h.counts().focused]).toEqual([[], 0, 0]);
  });

  it('falls back to today\'s send when Core switched the engine off (404 feature_unavailable)', async () => {
    const h = harness();
    h.send(engineSend('failed', '2026-11-17T10:00:00.000Z'));
    h.resendScript.push(refusal(404, { error: 'feature_unavailable' }));
    await h.driver.resend();
    expect(h.calls).toEqual(['resend', 'send']);
    expect(h.view().mode).toBe('legacy');
  });

  it('keeps the challenge and the typed code on 503, shows the server message, waits, then a new id', async () => {
    const h = harness();
    h.send(engineSend('failed', '2026-11-17T10:00:00.000Z'));
    const message = 'Codes are resting for a moment.';
    h.resendScript.push(refusal(503, { error: 'engine_unavailable', message }));
    const clearedBefore = h.counts().cleared;
    await h.driver.resend();
    expect([h.view().challengeId, h.counts().cleared, h.alerts.at(-1)]).toEqual(['c1', clearedBefore, message]);
    expect(h.view().resend).toBe('retryWait');
    await h.driver.resend();
    expect(h.calls).toEqual(['resend']);
    await h.clock.advanceTo(at(6));
    h.resendScript.push(engineSend('accepted', null));
    await h.driver.resend();
    expect(h.resendBodies[1]!.clientRequestId).not.toBe(h.resendBodies[0]!.clientRequestId);
  });

  it('reuses the clientRequestId only while Core has not answered', async () => {
    const h = harness();
    h.send(engineSend('failed', '2026-11-17T10:00:00.000Z'));
    h.resendScript.push(null, null);
    await h.driver.resend();
    expect(h.view().resend).toBe('busy');
    await h.clock.advanceTo(at(1));
    expect(h.alerts.at(-1)).toBe(defaultText('contact.error.network'));
    h.resendScript.push(engineSend('accepted', '2026-11-17T10:00:31.000Z'));
    await h.driver.resend();
    const ids = h.resendBodies.map((b) => b.clientRequestId);
    expect(new Set(ids).size).toBe(1);
    expect(h.resendBodies[0]).toEqual({ challengeId: 'c1', sessionId: 's1', clientRequestId: ids[0] });
    expect(h.driver.getSnapshot().state.pendingRequestId).toBeNull();
    expect(h.counts().focused).toBe(1);
  });

  it('shows no resend and makes no call when no further code can be sent', async () => {
    const h = harness();
    h.send(engineSend('accepted', null));
    expect([h.view().resend, h.view().resendSeconds]).toEqual(['hidden', null]);
    await h.driver.resend();
    expect(h.calls).toEqual([]);
  });

  it('a used-up code with resend ready posts /contact/resend, not /contact/send', async () => {
    const h = harness();
    h.send(engineSend('accepted', undefined));
    h.driver.codeUsedUp();
    expect([h.view().primary, h.view().codeField]).toEqual(['resendNew', 'disabled']);
    h.resendScript.push(engineSend('accepted', '2026-11-17T10:00:30.000Z'));
    await h.driver.resend();
    expect(h.calls).toEqual(['resend']);
    expect([h.view().primary, h.view().codeField]).toEqual(['verify', 'enabled']);
  });

  it('drops a resend answer for a challenge replaced meanwhile', async () => {
    const h = harness();
    h.send(engineSend('failed', '2026-11-17T10:00:00.000Z'));
    h.resendScript.push(engineSend('accepted', null));
    // The tap's answer is still on its way when another send replaces the challenge.
    const tap = h.driver.resend();
    h.send(engineSend('accepted', '2026-11-17T10:00:30.000Z', 'c2'));
    await tap;
    expect(h.view().challengeId).toBe('c2');
    expect(h.view().resend).toBe('countdown');
  });
});
