import { describe, expect, it } from 'vitest';
import { createStepRequests } from './contact-step-requests';

// The gate beside a check and beside a resend (round 5, decision 1, QA4-02 b).
// A check is held back only by a send or another check, never by a resend; a
// send the person taps is held back by all three.

function gate(engineBusy = false) {
  const state = { engineBusy };
  const requests = createStepRequests({ engineBusy: () => state.engineBusy });
  const hold = () => {
    let finish: () => void = () => undefined;
    const run = () => new Promise<void>((resolve) => { finish = resolve; });
    return { run, finish: () => finish() };
  };
  return { requests, state, hold };
}

describe('the step request gate', () => {
  it('refuses a check while a check is out, and runs it again once that one is done', async () => {
    const { requests, hold } = gate();
    const first = hold();
    const running = requests.check(first.run);
    let ran = 0;
    expect(await requests.check(async () => { ran += 1; })).toBe(false);
    first.finish();
    expect(await running).toBe(true);
    expect(await requests.check(async () => { ran += 1; })).toBe(true);
    expect(ran).toBe(1);
  });

  it('refuses a check while a send is out', async () => {
    const { requests, hold } = gate();
    const send = hold();
    const running = requests.send(send.run);
    let ran = 0;
    expect(await requests.check(async () => { ran += 1; })).toBe(false);
    send.finish();
    await running;
    expect(ran).toBe(0);
  });

  it('runs a check while a resend is in flight, but refuses a send', async () => {
    const { requests } = gate(true);
    let ran: string[] = [];
    expect(await requests.check(async () => { ran = [...ran, 'check']; })).toBe(true);
    expect(await requests.send(async () => { ran = [...ran, 'send']; })).toBe(false);
    expect(ran).toEqual(['check']);
  });

  it('refuses a send while a check is out', async () => {
    const { requests, hold } = gate();
    const check = hold();
    const running = requests.check(check.run);
    expect(await requests.send(async () => undefined)).toBe(false);
    check.finish();
    await running;
    expect(requests.busy()).toBe(false);
  });
});
