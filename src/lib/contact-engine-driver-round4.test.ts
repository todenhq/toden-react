import { describe, expect, it } from 'vitest';
import { at, engineSend, harness, refusal } from '../__tests__/engine-driver-harness';
import { createStepRequests, type StepRequests } from './contact-step-requests';

// Round 4 at the driver: at most three fresh poll budgets per code from 409
// `send_in_progress` (decision 2, M5-SEC-12); a check's "used up" answer
// belongs to the code it checked (decision 1); a send the engine queued behind
// a check waits at most 15 s (decision 3, M5-SEC-14); and the status poll
// skips while the resend's retry waits (M5-QA3-03).

const PAST = '2026-11-17T10:00:00.000Z';
const LATER = '2026-11-17T10:00:30.000Z';
const inProgress = refusal(409, { error: 'send_in_progress' });
const statusCalls = (calls: string[]) => calls.filter((c) => c.startsWith('status'));

describe('409 send_in_progress buys at most three fresh budgets per code (decision 2)', () => {
  it('a code gets at most 40 polls: the fourth 409 polls nothing and the line reads unknown', async () => {
    const h = harness();
    for (let i = 0; i < 60; i += 1) h.statusScript.push(engineSend('pending', LATER));
    h.send(engineSend('pending', LATER));
    await h.clock.advanceTo(at(31));
    for (let n = 1; n <= 3; n += 1) {
      h.resendScript.push(inProgress);
      await h.driver.resend();
      await h.clock.advanceTo(at(31 + n * 31));
      expect(statusCalls(h.calls)).toHaveLength(10 + n * 10);
    }
    h.resendScript.push(inProgress, inProgress);
    await h.driver.resend();
    expect([h.view().delivery, h.view().resend]).toEqual(['unknown', 'ready']);
    await h.driver.resend();
    await h.clock.advanceTo(at(400));
    expect(statusCalls(h.calls)).toHaveLength(40);
    expect(h.calls.filter((c) => c === 'resend')).toHaveLength(5);
  });

  it('the fourth 409 also stops a poll still running under the last budget', async () => {
    const h = harness();
    for (let i = 0; i < 60; i += 1) h.statusScript.push(engineSend('pending', LATER));
    h.send(engineSend('pending', LATER));
    await h.clock.advanceTo(at(31));
    for (let n = 0; n < 3; n += 1) {
      h.resendScript.push(inProgress);
      await h.driver.resend();
      await h.clock.advanceTo(at(35 + n * 4)); // one status answer clears busy (R12g, R12i)
    }
    const before = statusCalls(h.calls).length;
    h.resendScript.push(inProgress);
    await h.driver.resend();
    await h.clock.advanceTo(at(200));
    expect(statusCalls(h.calls)).toHaveLength(before);
  });
});

describe('a used-up answer and the code it checked (decision 1)', () => {
  it('an older code\'s answer leaves the resent code open; the current code\'s answer locks it', async () => {
    const h = harness();
    h.send(engineSend('accepted', PAST));
    h.resendScript.push(engineSend('pending', LATER));
    await h.driver.resend();
    expect(h.driver.getSnapshot().state.codeEpoch).toBe(2);
    h.driver.codeUsedUp(1);
    expect([h.view().codeField, h.view().primary]).toEqual(['enabled', 'verify']);
    h.driver.codeUsedUp(2);
    expect([h.view().codeField, h.view().primary]).toEqual(['disabled', 'resendNew']);
  });
});

/** The driver and the step's request gate on one fake clock, wired as useContactChallenge wires them. */
function wired() {
  let gate: StepRequests | null = null;
  const h = harness({
    busy: () => gate?.busy() ?? false,
    sendFresh: (stillWanted) => gate!.engineSend(async () => { h.calls.push('send'); }, stillWanted),
  });
  gate = createStepRequests({ engineBusy: () => h.driver.resendUnderWay(), timers: h.clock.timers, now: h.clock.now });
  const requests = gate;
  /** A resend held in flight, a check started beside it, then the resend's answer. */
  const answeredBesideCheck = (answer: ReturnType<typeof refusal>) => {
    h.send(engineSend('failed', PAST));
    const releaseResend = h.hold();
    const tap = h.driver.resend();
    let release: () => void = () => undefined;
    const check = requests.check(() => new Promise<void>((resolve) => { release = resolve; }));
    releaseResend(answer);
    return { tap, releaseCheck: async () => { release(); await check; } };
  };
  return { h, gate: requests, answeredBesideCheck };
}

describe('a send the engine queued behind a check waits at most 15 s (decision 3)', () => {
  it.each([
    ['410 challenge_expired', refusal(410, { error: 'challenge_expired' }), 'sendNew'],
    ['404 feature_unavailable', refusal(404, { error: 'feature_unavailable' }), 'verify'],
  ])('after a %s, a check answering at 14.9 s still lets it run once', async (_case, answer) => {
    const { h, answeredBesideCheck } = wired();
    const { tap, releaseCheck } = answeredBesideCheck(answer);
    await h.clock.advanceTo(at(14.9));
    expect(h.calls).toEqual(['resend']);
    await releaseCheck();
    await tap;
    await h.clock.advanceTo(at(20));
    expect(h.calls).toEqual(['resend', 'send']);
  });

  it.each([
    ['410 challenge_expired', refusal(410, { error: 'challenge_expired' }), 'sendNew'],
    ['404 feature_unavailable', refusal(404, { error: 'feature_unavailable' }), 'verify'],
  ])('after a %s, is dropped at 15 s: nothing sent later, no alert, the gate free once the check answers', async (_case, answer, primary) => {
    const { h, gate, answeredBesideCheck } = wired();
    const { tap, releaseCheck } = answeredBesideCheck(answer);
    await h.clock.advanceTo(at(1));
    const alerts = h.alerts.length;
    await h.clock.advanceTo(at(15));
    await tap;
    expect([h.calls, h.alerts.length, h.view().primary]).toEqual([['resend'], alerts, primary]);
    await releaseCheck();
    await h.clock.advanceTo(at(120));
    expect([h.calls, gate.busy()]).toEqual([['resend'], false]);
    expect(await gate.send(async () => { h.calls.push('tapped'); })).toBe(true);
    expect(h.calls).toEqual(['resend', 'tapped']);
  });
});

describe('the status poll skips while the resend retry waits (QA3-03)', () => {
  it('no status call inside the retry gap, nor while attempt 1 is out; polling resumes after', async () => {
    const h = harness();
    for (let i = 0; i < 10; i += 1) h.statusScript.push(engineSend('pending', PAST));
    h.send(engineSend('pending', PAST));
    await h.clock.advanceTo(at(2.5));
    h.resendScript.push(null);
    await h.driver.resend(); // lost: the retry falls due at 3.5 s, past the 3 s tick
    await h.clock.advanceTo(at(3.2));
    expect(statusCalls(h.calls)).toHaveLength(0);
    const release = h.hold();
    await h.clock.advanceTo(at(6.2)); // attempt 2 went at 3.5 s and is still out at the 6 s tick
    expect([h.calls, h.view().resend]).toEqual([['resend', 'resend'], 'busy']);
    release(inProgress);
    await h.clock.advanceTo(at(9.2));
    expect(statusCalls(h.calls)).toHaveLength(1);
  });
});
