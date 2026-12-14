import { describe, expect, it } from 'vitest';
import { at, engineSend, harness, refusal } from '../__tests__/engine-driver-harness';
import type { VectorResponse } from '../__tests__/contact-engine-vectors';

// The driver's hold on a sessionless code's bearer (4.9.0): stored from the
// send that created the code, sent on every resend and status read for that
// code, kept through Core's repeat of the send, dropped by any other send
// answer and by a fallback to today's send. Never in the published state.

const TOKEN = 'rt_Q2hhbGxlbmdlQmVhcmVyMDE';
const OTHER = 'rt_U2Vjb25kQmVhcmVyVG9rZW4';

const sessionless = (challengeId = 'c1', token: string | null = TOKEN): VectorResponse => ({
  status: 200,
  headers: {},
  body: { challengeId, expiresAt: '2026-11-17T10:10:00.000Z', deliveryChannel: 'whatsapp', codeLength: 6, ...(token ? { resendToken: token } : {}) },
});

describe('a sessionless code\'s bearer', () => {
  it('is stored from the send, sent on status reads and resends, and never published', async () => {
    const h = harness({ sessionId: null });
    h.send(sessionless());
    expect([h.view().mode, h.view().delivery, h.view().resend]).toEqual(['engine', 'pending', 'busy']);
    expect(JSON.stringify(h.driver.getSnapshot())).not.toContain(TOKEN);
    h.statusScript.push(engineSend('accepted', '2026-11-17T10:00:00.000Z'));
    await h.clock.advanceTo(at(3));
    expect([h.calls, h.statusTokens]).toEqual([['status:c1:undefined'], [TOKEN]]);
    h.resendScript.push(engineSend('pending', '2026-11-17T10:01:00.000Z'));
    await h.driver.resend('sms');
    expect(h.resendBodies[0]).toEqual({ challengeId: 'c1', clientRequestId: expect.any(String), switchTo: 'sms', resendToken: TOKEN, codeLength: 6 });
    expect(JSON.stringify([h.driver.getSnapshot(), h.alerts])).not.toContain(TOKEN);
  });

  it('is kept through Core\'s repeat of the send (same code, no bearer) and a refused send', async () => {
    const h = harness({ sessionId: null });
    h.send(sessionless());
    h.send(sessionless('c1', null));
    h.send(refusal(429, { error: 'send_rate_limited' }));
    expect(h.view().mode).toBe('engine');
    h.statusScript.push(engineSend('accepted', '2026-11-17T10:00:00.000Z'));
    await h.clock.advanceTo(at(3));
    expect(h.statusTokens).toEqual([TOKEN]);
  });

  it('is replaced by a new bearer, even for the same id, and dropped by a send for another code', async () => {
    const h = harness({ sessionId: null });
    h.send(sessionless());
    h.send(sessionless('c1', OTHER));
    h.statusScript.push(engineSend('accepted', '2026-11-17T10:00:00.000Z'));
    await h.clock.advanceTo(at(3));
    h.send(sessionless('c2', null));
    expect(h.view().mode).toBe('legacy');
    await h.driver.resend();
    expect(h.statusTokens).toEqual([OTHER]);
    expect(h.resendBodies).toEqual([]);
  });

  it('is dropped when a resend 404 falls back to today\'s send', async () => {
    const h = harness({ sessionId: null });
    h.send(sessionless());
    h.statusScript.push(refusal(404, { error: 'feature_unavailable' }));
    await h.clock.advanceTo(at(3));
    // The status read stopped quietly: no alert, the line reads "not confirmed", resend is open.
    expect([h.view().delivery, h.view().resend, h.alerts.filter(Boolean)]).toEqual(['unknown', 'ready', []]);
    h.resendScript.push(refusal(404, { error: 'feature_unavailable' }));
    await h.driver.resend();
    expect(h.calls).toEqual(['status:c1:undefined', 'resend', 'send']);
    expect(h.resendBodies[0]!.resendToken).toBe(TOKEN);
    expect(h.view().mode).toBe('legacy');
    // Core's repeat of today's send (the same code, no bearer) stays today's: the bearer does not come back.
    h.send(sessionless('c1', null));
    await h.clock.advanceTo(at(60));
    expect(h.view().mode).toBe('legacy');
    expect(h.calls).toEqual(['status:c1:undefined', 'resend', 'send']);
  });

  it('is never sent by a flow with a session', async () => {
    const h = harness();
    h.send(engineSend('failed', '2026-11-17T10:00:00.000Z'));
    h.resendScript.push(engineSend('pending', '2026-11-17T10:01:00.000Z'));
    h.statusScript.push(engineSend('accepted', '2026-11-17T10:01:00.000Z'));
    await h.driver.resend();
    await h.clock.advanceTo(at(3));
    expect(h.resendBodies[0]).toEqual({ challengeId: 'c1', sessionId: 's1', clientRequestId: expect.any(String) });
    expect(h.statusTokens).toEqual([undefined]);
  });
});
