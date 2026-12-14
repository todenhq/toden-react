import { describe, expect, it } from 'vitest';
import { at, engineSend, harness, refusal } from '../__tests__/engine-driver-harness';

// Decision 2 (review M5-QA2-04): a resend that Core is still sending (409
// `send_in_progress`) is followed with status polls, even after the code's own
// ten polls were spent. Each of the first three 409s for a code gets a fresh
// budget of its own; the cap is in contact-engine-driver-round4.test.ts.

const LATER = '2026-11-17T10:00:30.000Z';
const statusCalls = (calls: string[]) => calls.filter((c) => c.startsWith('status'));

describe('polling after a 409 send_in_progress (decision 2)', () => {
  it('polls again every 3 s, up to 10 times, after the code spent its own budget', async () => {
    const h = harness();
    for (let i = 0; i < 20; i += 1) h.statusScript.push(engineSend('pending', LATER));
    h.send(engineSend('pending', LATER));
    await h.clock.advanceTo(at(31));
    expect([statusCalls(h.calls).length, h.view().delivery, h.view().resend]).toEqual([10, 'unknown', 'ready']);

    h.resendScript.push(refusal(409, { error: 'send_in_progress' }));
    await h.driver.resend();
    expect([h.view().resend, h.view().delivery]).toEqual(['busy', 'pending']);
    await h.clock.advanceTo(at(33.9));
    expect(statusCalls(h.calls)).toHaveLength(10);
    expect([h.view().resend, h.view().delivery]).toEqual(['busy', 'pending']);

    await h.clock.advanceTo(at(34));
    expect(statusCalls(h.calls)).toHaveLength(11);
    await h.clock.advanceTo(at(120));
    expect(statusCalls(h.calls)).toHaveLength(20);
    expect([h.view().delivery, h.view().resend]).toEqual(['unknown', 'ready']);
  });

  it('a second 409 gets another budget; nothing polls once that one is spent', async () => {
    const h = harness();
    for (let i = 0; i < 40; i += 1) h.statusScript.push(engineSend('pending', LATER));
    h.send(engineSend('pending', LATER));
    await h.clock.advanceTo(at(31));
    h.resendScript.push(refusal(409, { error: 'send_in_progress' }), refusal(409, { error: 'send_in_progress' }));
    await h.driver.resend();
    await h.clock.advanceTo(at(70));
    await h.driver.resend();
    await h.clock.advanceTo(at(200));
    expect(statusCalls(h.calls)).toHaveLength(30);
  });
});
