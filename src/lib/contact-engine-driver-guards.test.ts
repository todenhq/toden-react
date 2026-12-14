import { describe, expect, it } from 'vitest';
import { at, engineSend, harness } from '../__tests__/engine-driver-harness';
import { createStepRequests, type StepRequests } from './contact-step-requests';

// What keeps the engine from sending twice, polling without end, or reusing a
// request id that Core has long since answered (review M5-SEC-01, -03, -06).
// A check beside a resend: contact-engine-driver-checks.test.ts.

const PAST = '2026-11-17T10:00:00.000Z';
const LATER = '2026-11-17T10:00:30.000Z';

/** A driver and the step's request gate, wired the way the hooks wire them. */
function gated() {
  let requests: StepRequests | null = null;
  const h = harness({ busy: () => requests?.busy() ?? false });
  const gate = createStepRequests({ engineBusy: () => h.driver.resendUnderWay(), timers: h.clock.timers, now: h.clock.now });
  requests = gate;
  const otherChannelTap = () => gate.send(async () => { h.calls.push('send'); });
  return { h, gate, otherChannelTap };
}

describe('one request at a time (M5-SEC-01)', () => {
  it('a send from the other-channel link waits while a resend is in flight', async () => {
    const { h, otherChannelTap } = gated();
    h.send(engineSend('failed', PAST));
    const release = h.hold();
    const tap = h.driver.resend();
    expect(await otherChannelTap()).toBe(false);
    release(engineSend('accepted', LATER));
    await tap;
    expect(h.calls).toEqual(['resend']);
  });

  it('a send waits while a resend waits on its automatic retry', async () => {
    const { h, otherChannelTap } = gated();
    h.send(engineSend('failed', PAST));
    h.resendScript.push(null, engineSend('accepted', LATER));
    await h.driver.resend();
    expect(await otherChannelTap()).toBe(false);
    await h.clock.advanceTo(at(2));
    expect(h.calls).toEqual(['resend', 'resend']);
  });

  it('a resend tap waits while a send is in flight, and a second send is refused', async () => {
    const { h, gate } = gated();
    h.send(engineSend('failed', PAST));
    let finish: () => void = () => undefined;
    const first = gate.send(() => new Promise<void>((resolve) => { finish = resolve; }));
    await h.driver.resend();
    expect(await gate.send(async () => { h.calls.push('send'); })).toBe(false);
    finish();
    expect(await first).toBe(true);
    expect([h.calls, gate.busy()]).toEqual([[], false]);
  });

  it('a new challenge replacing one that waits on its retry leaves nothing marked as resending', async () => {
    const h = harness();
    h.send(engineSend('failed', PAST));
    h.resendScript.push(null);
    await h.driver.resend();
    expect(h.driver.getSnapshot().resending).toBe(true);
    h.send(engineSend('accepted', LATER, 'c2'));
    expect(h.driver.getSnapshot().resending).toBe(false);
    await h.clock.advanceTo(at(5));
    expect(h.calls).toEqual(['resend']);
  });
});

describe('one poll budget per code (M5-SEC-03)', () => {
  it('a replayed send does not buy ten more polls; a resent code gets its own ten', async () => {
    const h = harness();
    for (let i = 0; i < 40; i += 1) h.statusScript.push(engineSend('pending', LATER));
    h.send(engineSend('pending', LATER));
    await h.clock.advanceTo(at(13));
    expect(h.calls).toHaveLength(4);
    h.send(engineSend('pending', LATER)); // Core replays c1: nothing new was sent.
    await h.clock.advanceTo(at(120));
    expect([h.calls.length, h.view().delivery]).toEqual([10, 'unknown']);
    h.send(engineSend('pending', LATER));
    await h.clock.advanceTo(at(240));
    expect([h.calls.length, h.view().delivery]).toEqual([10, 'unknown']);
    h.resendScript.push(engineSend('pending', '2026-11-17T10:04:30.000Z'));
    await h.driver.resend();
    await h.clock.advanceTo(at(400));
    expect(h.calls.filter((c) => c.startsWith('status'))).toHaveLength(20);
  });
});

describe('a kept clientRequestId (M5-SEC-06)', () => {
  it('expires a minute after Core last failed to answer: a later tap mints a new one', async () => {
    const h = harness();
    h.send(engineSend('failed', PAST));
    h.resendScript.push(null, null);
    await h.driver.resend();
    await h.clock.advanceTo(at(1));
    expect(h.view().resendTap).toBe('resendSameId');
    await h.clock.advanceTo(at(62));
    expect(h.view().resendTap).toBe('resend');
    h.resendScript.push(engineSend('accepted', null));
    await h.driver.resend();
    expect(h.resendBodies[2]!.clientRequestId).not.toBe(h.resendBodies[0]!.clientRequestId);
  });

  it('is dropped when the code is used up: the person had that code, so the resend went out', async () => {
    const h = harness();
    h.send(engineSend('accepted', undefined));
    h.resendScript.push(null, null);
    await h.driver.resend();
    await h.clock.advanceTo(at(1));
    h.driver.codeUsedUp();
    expect(h.driver.getSnapshot().state.pendingRequestId).toBeNull();
    h.resendScript.push(engineSend('accepted', LATER));
    await h.driver.resend();
    expect(h.resendBodies[2]!.clientRequestId).not.toBe(h.resendBodies[0]!.clientRequestId);
  });

  it('is dropped, with the busy state, when Core answers 200 for another challenge', async () => {
    const h = harness();
    h.send(engineSend('failed', PAST));
    h.resendScript.push(null, engineSend('accepted', null, 'c9'));
    await h.driver.resend();
    await h.clock.advanceTo(at(2));
    expect(h.view().challengeId).toBe('c1');
    expect([h.driver.getSnapshot().state.pendingRequestId, h.view().resend]).toEqual([null, 'ready']);
  });
});

describe('two resend taps before the first answer (round 5, decision 1, QA4-02 c)', () => {
  it('post one /contact/resend: the view still reads ready, only the driver stops the second', async () => {
    const h = harness();
    h.send(engineSend('failed', PAST));
    const release = h.hold();
    const first = h.driver.resend();
    const second = h.driver.resend();
    expect(h.view().resend).toBe('ready');
    release(engineSend('accepted', LATER));
    await Promise.all([first, second]);
    expect(h.calls).toEqual(['resend']);
  });
});
