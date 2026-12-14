import { describe, expect, it } from 'vitest';
import { at, engineSend, harness, refusal } from '../__tests__/engine-driver-harness';
import type { VectorResponse } from '../__tests__/contact-engine-vectors';

// The status poll cap, round 9: a call dropped at a leave is never why a
// delivered code reads "not confirmed" (QA8-01); a replayed send while a call
// is out counts that call, so replays buy no polls (QA8-02); a send or resend
// answer that ends the session stops the poll (QA8-04).

const LATER = '2026-11-17T10:00:30.000Z';
const EARLIER = '2026-11-17T09:59:00.000Z';
const statusCalls = (calls: string[]) => calls.filter((c) => c.startsWith('status'));

function held(h: ReturnType<typeof harness>) {
  let release: (r: VectorResponse | null) => void = () => undefined;
  h.statusScript.push(new Promise<VectorResponse | null>((resolve) => { release = resolve; }));
  return release;
}

describe('the last budgeted call dropped at a leave (QA8-01)', () => {
  it('9 polls used, call 10 out at the leave, Core says accepted: the return makes one more call, which reads accepted', async () => {
    const h = harness();
    h.send(engineSend('pending', LATER));
    for (let i = 0; i < 9; i += 1) h.statusScript.push(engineSend('pending', LATER));
    await h.clock.advanceTo(at(27));
    expect(statusCalls(h.calls)).toHaveLength(9);
    const releaseTenth = held(h);
    h.statusScript.push(engineSend('accepted', LATER));
    await h.clock.advanceTo(at(30)); // call 10 is out
    h.driver.detach();
    h.driver.attach();
    releaseTenth(engineSend('accepted', LATER)); // dropped: it was out at the leave
    await h.clock.advanceTo(at(31));
    expect(h.view().delivery).toBe('pending');
    await h.clock.advanceTo(at(600));
    expect(statusCalls(h.calls)).toHaveLength(11);
    expect(h.view().delivery).toBe('accepted');
    // Ten minutes in, the code has expired: the only line is that one (owner, 2026-12-10).
    expect(h.view().statusKey).toBe('contact.delivery.expired');
  });
});

describe('a replayed send while a status call is out (QA8-02)', () => {
  it('30 replayed sends, each with a call out, send 11 status calls on one key (the cap and one extra)', async () => {
    const h = harness();
    h.send(engineSend('pending', LATER));
    const releases: Array<(r: VectorResponse | null) => void> = [];
    for (let i = 0; i < 40; i += 1) releases.push(held(h));
    let t = 0;
    for (let i = 0; i < 30; i += 1) {
      t += 3;
      await h.clock.advanceTo(at(t));
      h.send(engineSend('pending', LATER));
    }
    releases.forEach((release) => release(engineSend('pending', LATER)));
    await h.clock.advanceTo(at(t + 600));
    expect(statusCalls(h.calls)).toHaveLength(11);
    expect(h.view().delivery).toBe('unknown');
  });

  it('a send for a new code while a call is out gives the new code its full ten', async () => {
    const h = harness();
    h.send(engineSend('pending', LATER));
    const releaseOld = held(h);
    for (let i = 0; i < 20; i += 1) h.statusScript.push(engineSend('pending', LATER, 'c2'));
    await h.clock.advanceTo(at(3)); // c1's call is out
    h.send(engineSend('pending', LATER, 'c2'));
    releaseOld(engineSend('pending', LATER));
    await h.clock.advanceTo(at(600));
    expect(statusCalls(h.calls).filter((c) => c.startsWith('status:c2'))).toHaveLength(10);
  });
});

describe('an answer that ends the session stops the poll (QA8-04)', () => {
  const declined = refusal(409, { error: 'session_declined', message: 'Declined' });

  it('a send answer', async () => {
    const h = harness({ endSession: () => true });
    for (let i = 0; i < 20; i += 1) h.statusScript.push(engineSend('pending', LATER));
    h.send(engineSend('pending', LATER));
    await h.clock.advanceTo(at(4));
    h.send(declined);
    await h.clock.advanceTo(at(600));
    expect(statusCalls(h.calls)).toHaveLength(1);
  });

  it('a resend answer', async () => {
    const h = harness({ endSession: () => true });
    for (let i = 0; i < 20; i += 1) h.statusScript.push(engineSend('pending', EARLIER));
    h.send(engineSend('pending', EARLIER));
    await h.clock.advanceTo(at(4));
    h.resendScript.push(declined);
    await h.driver.resend();
    expect(h.calls).toContain('resend');
    await h.clock.advanceTo(at(600));
    expect(statusCalls(h.calls)).toHaveLength(1);
  });
});
