import { describe, expect, it } from 'vitest';
import { at, engineSend, harness } from '../__tests__/engine-driver-harness';
import type { VectorResponse } from '../__tests__/contact-engine-vectors';
import type { ChallengePoller } from './challenge-poller';
import { createEngineLeaves } from './contact-engine-leaves';
import { initialEngineState } from './contact-engine-state';
import type { EngineState } from './contact-engine-types';

// The status poll across detach and attach, round 8: a status call out at the
// detach is dropped even after a re-attach (QA7-01) and counts as a used poll
// (QA7-03), with one extra call on the return when it was the last one
// (round 9, QA8-01); attach restarts the poll only while the state still
// wants it (QA7-02, QA8-03); a second detach keeps the first one's restart
// (QA7-05).

const LATER = '2026-11-17T10:00:30.000Z';
const statusCalls = (calls: string[]) => calls.filter((c) => c.startsWith('status'));

/** A status answer that stays out until the test releases it. */
function held(h: ReturnType<typeof harness>) {
  let release: (r: VectorResponse | null) => void = () => undefined;
  h.statusScript.push(new Promise<VectorResponse | null>((resolve) => { release = resolve; }));
  return release;
}

describe('a status call out at the detach (QA7-01)', () => {
  it('answering after the re-attached chain said accepted changes nothing, and no more polls run', async () => {
    const h = harness();
    h.send(engineSend('pending', LATER));
    const releaseA = held(h);
    h.statusScript.push(engineSend('accepted', LATER));
    await h.clock.advanceTo(at(3)); // call A is out
    h.driver.detach();
    h.driver.attach();
    await h.clock.advanceTo(at(6.5)); // call B answers accepted
    expect(h.view().delivery).toBe('accepted');
    releaseA(engineSend('pending', LATER));
    await h.clock.advanceTo(at(7));
    expect(h.view().delivery).toBe('accepted');
    expect([h.view().resend === 'busy', h.driver.getSnapshot().resending]).toEqual([false, false]);
    await h.clock.advanceTo(at(600));
    expect(statusCalls(h.calls)).toHaveLength(2);
  });
});

describe('the cap per code across leaves (QA7-03)', () => {
  it('50 leaves, each with a status call out, send 11 status calls in all (the cap and one extra)', async () => {
    const h = harness();
    h.send(engineSend('pending', LATER));
    const releases: Array<(r: VectorResponse | null) => void> = [];
    for (let i = 0; i < 60; i += 1) releases.push(held(h));
    let t = 0;
    for (let i = 0; i < 50; i += 1) {
      t += 3;
      await h.clock.advanceTo(at(t));
      h.driver.detach();
      h.driver.attach();
      releases[i]?.(engineSend('pending', LATER));
    }
    releases.forEach((release) => release(engineSend('pending', LATER)));
    await h.clock.advanceTo(at(t + 600));
    expect(statusCalls(h.calls)).toHaveLength(11);
    expect(h.view().delivery).toBe('unknown');
  });

  it('on web a spent budget, its extra call used, reads unknown inside attach(), with no timer run', async () => {
    const h = harness();
    h.send(engineSend('pending', LATER));
    for (let i = 0; i < 10; i += 1) {
      held(h);
      await h.clock.advanceTo(at(3 * (i + 1)));
      h.driver.detach();
      if (i < 9) h.driver.attach();
    }
    h.driver.attach(); // the 10th call was dropped at the leave: one more call (QA8-01)
    held(h);
    await h.clock.advanceTo(at(33));
    h.driver.detach();
    expect(h.view().delivery).toBe('pending');
    h.driver.attach();
    expect(h.view().delivery).toBe('unknown');
    expect(statusCalls(h.calls)).toHaveLength(11);
  });
});

describe('attach restarts the poll only while the state wants it (QA7-02)', () => {
  it('a send answered accepted while detached is not polled on attach', async () => {
    const h = harness();
    h.statusScript.push(engineSend('pending', LATER), engineSend('accepted', LATER, 'c2'));
    h.send(engineSend('pending', LATER));
    await h.clock.advanceTo(at(4));
    h.driver.detach();
    h.send(engineSend('accepted', LATER, 'c2'));
    h.driver.attach();
    await h.clock.advanceTo(at(600));
    expect(statusCalls(h.calls)).toEqual(['status:c1:s1']);
    expect(h.view().delivery).toBe('accepted');
  });

  it('a send answered pending while detached, with a poll running, is polled under its own key on attach', async () => {
    const h = harness();
    h.statusScript.push(engineSend('pending', LATER), engineSend('accepted', LATER, 'c2'));
    h.send(engineSend('pending', LATER));
    await h.clock.advanceTo(at(4));
    h.driver.detach();
    h.send(engineSend('pending', LATER, 'c2'));
    h.driver.attach();
    await h.clock.advanceTo(at(600));
    expect(statusCalls(h.calls)).toEqual(['status:c1:s1', 'status:c2:s1']);
    expect(h.view().delivery).toBe('accepted');
  });

  const running = (isRunning: () => boolean = () => true) => {
    const started: string[] = [];
    const poller: ChallengePoller = { start: (key) => started.push(key), stop: () => undefined, running: isRunning };
    return { started, leaves: createEngineLeaves(poller) };
  };
  const pendingLine: EngineState = {
    ...initialEngineState, mode: 'engine', challengeId: 'c1', delivery: { status: 'pending', sendCount: 1 } as EngineState['delivery'],
  };

  it.each([
    ['a pending line', pendingLine, 1],
    ['an unknown line', { ...pendingLine, delivery: { ...pendingLine.delivery!, status: 'unknown' } }, 1],
    ['a 409 send in progress on an accepted line', { ...pendingLine, inProgress: true, delivery: { ...pendingLine.delivery!, status: 'accepted' } }, 1],
    ['a spent poll (pollStopped)', { ...pendingLine, pollStopped: true }, 0],
    ['an accepted line', { ...pendingLine, delivery: { ...pendingLine.delivery!, status: 'accepted' } }, 0],
    ['legacy mode', { ...pendingLine, mode: 'legacy' }, 0],
  ] as Array<[string, EngineState, number]>)('%s', (_name, state, starts) => {
    const { started, leaves } = running();
    leaves.leave();
    leaves.back(state);
    expect(started).toHaveLength(starts);
  });

  it('no poll running at the leave: the return starts nothing (QA8-03)', () => {
    const { started, leaves } = running(() => false);
    leaves.leave();
    leaves.back(pendingLine);
    expect(started).toEqual([]);
  });

  it('leave (running), back, leave (not running), back: the second back starts nothing (QA8-03)', () => {
    let isRunning = true;
    const { started, leaves } = running(() => isRunning);
    leaves.leave();
    leaves.back(pendingLine);
    expect(started).toHaveLength(1);
    isRunning = false;
    leaves.leave();
    leaves.back(pendingLine);
    expect(started).toHaveLength(1);
  });
});

describe('a second detach keeps the restart (QA7-05)', () => {
  it('detach, detach, attach still polls the pending line', async () => {
    const h = harness();
    for (let i = 0; i < 20; i += 1) h.statusScript.push(engineSend('pending', LATER));
    h.send(engineSend('pending', LATER));
    h.driver.detach();
    h.driver.detach();
    h.driver.attach();
    await h.clock.advanceTo(at(4));
    expect(statusCalls(h.calls)).toHaveLength(1);
  });
});
