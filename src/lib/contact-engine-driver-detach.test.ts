import { describe, expect, it } from 'vitest';
import { at, engineSend, harness, refusal } from '../__tests__/engine-driver-harness';

// Detaching while the resend's automatic retry waits must leave nothing stuck:
// Resend is not busy again, and the kept id follows the stamped 60 s rule
// (round 6, decision 5, M5-SEC6-01).

const PAST = '2026-11-17T09:59:00.000Z';

/** A resend whose first attempt got no answer, so its retry waits; then the step detaches. */
async function detachedWhileRetryWaits() {
  const h = harness();
  h.send(engineSend('accepted', PAST));
  h.resendScript.push(null);
  await h.driver.resend();
  expect(h.driver.getSnapshot().resending).toBe(true);
  h.driver.detach();
  return h;
}

describe('detach while the retry waits (M5-SEC6-01)', () => {
  it('publishes at once: the snapshot is no longer resending and the retry flag is clear', async () => {
    const h = harness();
    h.send(engineSend('accepted', PAST));
    h.resendScript.push(null);
    await h.driver.resend();
    let heard = 0;
    h.driver.subscribe(() => { heard += 1; });
    h.driver.detach();
    expect(heard).toBeGreaterThan(0);
    expect([h.driver.getSnapshot().resending, h.driver.getSnapshot().state.retryPending]).toEqual([false, false]);
  });

  it('after attach, Resend is ready and a tap within 60 s reuses the stamped id', async () => {
    const h = await detachedWhileRetryWaits();
    h.driver.attach();
    await h.clock.advanceTo(at(30));
    expect(h.view().resend).toBe('ready');
    h.resendScript.push(engineSend('accepted', PAST));
    await h.driver.resend();
    expect(h.calls.filter((c) => c === 'resend')).toHaveLength(2);
    expect(h.resendBodies[1]?.clientRequestId).toBe(h.resendBodies[0]?.clientRequestId);
  });

  it('after 60 s the stamped id is dropped: Resend is ready and the tap mints a new id', async () => {
    const h = await detachedWhileRetryWaits();
    h.driver.attach();
    await h.clock.advanceTo(at(600));
    expect(h.view().resend).toBe('ready');
    h.resendScript.push(engineSend('accepted', PAST));
    await h.driver.resend();
    expect(h.resendBodies).toHaveLength(2);
    expect(h.resendBodies[1]?.clientRequestId).not.toBe(h.resendBodies[0]?.clientRequestId);
  });

  it('settles an attempt 2 that is out at detach: its late answer is dropped and Resend is ready', async () => {
    const h = harness();
    h.send(engineSend('accepted', PAST));
    h.resendScript.push(null);
    await h.driver.resend();
    const release = h.hold();
    await h.clock.advanceTo(at(1));
    expect(h.calls.filter((c) => c === 'resend')).toHaveLength(2);
    h.driver.detach();
    release(null);
    await h.clock.advanceTo(at(2));
    h.driver.attach();
    expect([h.driver.getSnapshot().resending, h.view().resend]).toEqual([false, 'ready']);
  });

  it('a detach with no retry waiting changes nothing', () => {
    const h = harness();
    h.send(engineSend('accepted', PAST));
    const before = h.driver.getSnapshot().state;
    h.driver.detach();
    expect(h.driver.getSnapshot().state).toBe(before);
  });
});

// A detach stops the status poll; attach restarts it under the same budget
// key, so a 409 send_in_progress or a pending line still settles, and the
// count per code stands (round 7, QA6-02, M5-SEC7-01).

const LATER = '2026-11-17T10:00:30.000Z';
const statusCalls = (calls: string[]) => calls.filter((c) => c.startsWith('status'));

describe('the status poll across detach and attach (M5-SEC7-01)', () => {
  it('a 409 send_in_progress is followed after attach, and Resend is not left busy', async () => {
    const h = harness();
    h.send(engineSend('accepted', PAST));
    h.resendScript.push(refusal(409, { error: 'send_in_progress' }));
    await h.driver.resend();
    expect(h.view().resend).toBe('busy');
    h.driver.detach();
    h.driver.attach();
    h.statusScript.push(engineSend('accepted', LATER));
    await h.clock.advanceTo(at(4));
    expect(statusCalls(h.calls)).toHaveLength(1);
    expect([h.driver.getSnapshot().state.inProgress, h.view().resend === 'busy']).toEqual([false, false]);
  });

  it('a 409 whose budget runs out after attach still frees Resend', async () => {
    const h = harness();
    h.send(engineSend('accepted', PAST));
    h.resendScript.push(refusal(409, { error: 'send_in_progress' }));
    await h.driver.resend();
    for (let i = 0; i < 20; i += 1) h.statusScript.push(engineSend('pending', PAST));
    h.driver.detach();
    h.driver.attach();
    await h.clock.advanceTo(at(300));
    expect(statusCalls(h.calls)).toHaveLength(10);
    expect([h.view().delivery, h.view().resend]).toEqual(['unknown', 'ready']);
  });

  it('a pending line polled twice keeps polling after attach and can reach accepted', async () => {
    const h = harness();
    h.statusScript.push(engineSend('pending', LATER), engineSend('pending', LATER), engineSend('accepted', LATER));
    h.send(engineSend('pending', LATER));
    await h.clock.advanceTo(at(7));
    expect(statusCalls(h.calls)).toHaveLength(2);
    h.driver.detach();
    await h.clock.advanceTo(at(20));
    expect(statusCalls(h.calls)).toHaveLength(2);
    h.driver.attach();
    await h.clock.advanceTo(at(24));
    expect(statusCalls(h.calls)).toHaveLength(3);
    expect(h.view().delivery).toBe('accepted');
  });

  it('re-attaching does not reset the budget: one code gets 10 polls in all', async () => {
    const h = harness();
    for (let i = 0; i < 40; i += 1) h.statusScript.push(engineSend('pending', LATER));
    h.send(engineSend('pending', LATER));
    for (let s = 4; s <= 40; s += 4) {
      await h.clock.advanceTo(at(s));
      h.driver.detach();
      h.driver.attach();
    }
    await h.clock.advanceTo(at(300));
    expect(statusCalls(h.calls)).toHaveLength(10);
    expect(h.view().delivery).toBe('unknown');
  });

  it('a detach with no poll running starts none on attach', async () => {
    const h = harness();
    h.send(engineSend('accepted', PAST));
    h.driver.detach();
    h.driver.attach();
    await h.clock.advanceTo(at(120));
    expect(statusCalls(h.calls)).toHaveLength(0);
  });
});
