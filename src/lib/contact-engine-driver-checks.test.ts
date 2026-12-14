import { describe, expect, it } from 'vitest';
import { at, engineSend, harness, refusal } from '../__tests__/engine-driver-harness';
import { createStepRequests, type StepRequests } from './contact-step-requests';

// One rule for a check and a resend (round 3, decision 3; review M5-SEC-09,
// M5-SEC-10, M5-QA2-05): a check may run while a resend is out; the resend's
// automatic retry waits for it, at most 15 s; and a send the engine itself
// asks for (404 `feature_unavailable`, 410) runs once after it. That send also
// waits 15 s at most (round 4, decision 3): contact-engine-driver-round4.test.ts.
// "None after a verified check" runs through the real hook:
// steps/contact-engine-flow-checks.test.tsx.

const PAST = '2026-11-17T10:00:00.000Z';
const LATER = '2026-11-17T10:00:30.000Z';

/** The driver and the step's request gate, wired the way useContactChallenge wires them. */
function wired() {
  let gate: StepRequests | null = null;
  const h = harness({
    busy: () => gate?.busy() ?? false,
    sendFresh: (stillWanted) => gate!.engineSend(async () => { h.calls.push('send'); }, stillWanted),
  });
  gate = createStepRequests({ engineBusy: () => h.driver.resendUnderWay(), timers: h.clock.timers, now: h.clock.now });
  const requests = gate;
  /** A check that stays out until released. */
  const holdCheck = () => {
    let release: () => void = () => undefined;
    const ran = requests.check(() => new Promise<void>((resolve) => { release = resolve; }));
    return { ran, release: async () => { release(); await ran; } };
  };
  return { h, gate: requests, holdCheck };
}

describe('a check while a resend is out (decision 3)', () => {
  it('is allowed beside a resend in flight', async () => {
    const { h, gate } = wired();
    h.send(engineSend('failed', PAST));
    const release = h.hold();
    const tap = h.driver.resend();
    expect(await gate.check(async () => { h.calls.push('check'); })).toBe(true);
    release(engineSend('accepted', LATER));
    await tap;
    expect(h.calls).toEqual(['resend', 'check']);
  });
});

describe('the automatic retry behind a check (decision 3)', () => {
  it('waits for a check, then goes with the same id as soon as it answers', async () => {
    const { h, holdCheck } = wired();
    h.send(engineSend('failed', PAST));
    h.resendScript.push(null, engineSend('accepted', LATER));
    await h.driver.resend();
    const check = holdCheck();
    await h.clock.advanceTo(at(10));
    expect([h.calls, h.view().resend]).toEqual([['resend'], 'busy']);
    await check.release();
    await h.clock.advanceTo(at(11));
    expect(h.calls).toEqual(['resend', 'resend']);
    expect(h.resendBodies[1]!.clientRequestId).toBe(h.resendBodies[0]!.clientRequestId);
  });

  it('keeps the id in flight when the check uses the code up, and the retry still goes (R20a, R20b)', async () => {
    const { h, holdCheck } = wired();
    h.send(engineSend('failed', PAST));
    h.resendScript.push(null, engineSend('accepted', LATER));
    await h.driver.resend();
    const check = holdCheck();
    await h.clock.advanceTo(at(3));
    h.driver.codeUsedUp();
    await check.release();
    await h.clock.advanceTo(at(4));
    expect(h.resendBodies.map((b) => b.clientRequestId)).toEqual([h.resendBodies[0]!.clientRequestId, h.resendBodies[0]!.clientRequestId]);
    expect(h.view().codeField).toBe('enabled');
  });

  it('is dropped 15 s after it fell due when the check is still out: no attempt 2, no alert', async () => {
    const { h, holdCheck } = wired();
    h.send(engineSend('failed', PAST));
    h.resendScript.push(null);
    await h.driver.resend();
    const alerts = h.alerts.length;
    const check = holdCheck();
    await h.clock.advanceTo(at(15.9));
    expect([h.calls, h.view().resend, h.driver.getSnapshot().resending]).toEqual([['resend'], 'busy', true]);
    await h.clock.advanceTo(at(16));
    expect([h.calls, h.view().resend, h.driver.getSnapshot().resending]).toEqual([['resend'], 'ready', false]);
    expect(h.alerts).toHaveLength(alerts);
    await check.release();
    await h.clock.advanceTo(at(120));
    expect(h.calls).toEqual(['resend']);
  });

  it.each([
    ['reuses the id 59.9 s after the drop', 75.9, true],
    ['mints a new id 60 s after the drop', 76, false],
  ])('%s', async (_case, tapAt, same) => {
    const { h, holdCheck } = wired();
    h.send(engineSend('failed', PAST));
    h.resendScript.push(null, engineSend('accepted', null));
    await h.driver.resend();
    const check = holdCheck();
    await h.clock.advanceTo(at(16));
    await check.release();
    await h.clock.advanceTo(at(tapAt));
    await h.driver.resend();
    expect(h.calls).toEqual(['resend', 'resend']);
    expect(h.resendBodies[1]!.clientRequestId === h.resendBodies[0]!.clientRequestId).toBe(same);
  });
});

describe('a send the engine asks for, with a check out (decision 3)', () => {
  it.each([
    ['404 feature_unavailable', refusal(404, { error: 'feature_unavailable' })],
    ['410 challenge_expired', refusal(410, { error: 'challenge_expired' })],
  ])('after a %s runs exactly once, after the check', async (_case, answer) => {
    const { h, gate, holdCheck } = wired();
    h.send(engineSend('failed', PAST));
    const release = h.hold();
    const tap = h.driver.resend();
    const check = holdCheck();
    release(answer);
    await h.clock.advanceTo(at(1));
    expect(h.calls).toEqual(['resend']);
    // A person's send stays refused meanwhile (M5-SEC-01).
    expect(await gate.send(async () => { h.calls.push('tapped'); })).toBe(false);
    await check.release();
    await tap;
    await h.clock.advanceTo(at(5));
    expect(h.calls).toEqual(['resend', 'send']);
  });

  it('does not run when the step went away before the check answered', async () => {
    const { h, holdCheck } = wired();
    h.send(engineSend('failed', PAST));
    const release = h.hold();
    const tap = h.driver.resend();
    const check = holdCheck();
    release(refusal(410, { error: 'challenge_expired' }));
    await h.clock.advanceTo(at(1));
    h.driver.detach();
    await check.release();
    await tap;
    expect(h.calls).toEqual(['resend']);
  });
});
