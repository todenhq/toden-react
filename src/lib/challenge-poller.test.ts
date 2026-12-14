import { describe, expect, it } from 'vitest';
import { describeInMonorepo } from '../__tests__/monorepo';
import { VECTORS } from '../__tests__/contact-engine-vectors';
import { createFakeClock } from '../__tests__/fake-clock';
import { createChallengePoller, POLL_INTERVAL_MS, POLL_MAX, type PollTick } from './challenge-poller';

type Scenario = (typeof VECTORS.poller.scenarios)[number];

async function run(scenario: Scenario) {
  const clock = createFakeClock();
  const fetches: number[] = [];
  let queue: PollTick[] = [...scenario.ticks];
  const exhaustedAt: number[] = [];
  const poller = createChallengePoller({
    tick: async () => {
      const outcome = queue.shift() ?? 'stop';
      if (outcome === 'skip') return outcome;
      fetches.push(clock.now());
      if (scenario.fetchDurationMs) await clock.sleep(scenario.fetchDurationMs);
      return outcome;
    },
    onExhausted: () => {
      exhaustedAt.push(clock.now());
    },
    intervalMs: VECTORS.poller.intervalMs,
    maxPolls: VECTORS.poller.maxPolls,
    timers: clock.timers,
  });
  poller.start('code_1');
  if (scenario.restartAtMs !== undefined) {
    await clock.advanceTo(scenario.restartAtMs);
    queue = [...(scenario.ticksAfterRestart ?? [])];
    poller.start(scenario.restartFor === 'newCode' ? 'code_2' : 'code_1');
  }
  const stopAt = scenario.stopAtMs ?? scenario.unmountAtMs;
  if (stopAt !== undefined) {
    await clock.advanceTo(stopAt);
    poller.stop();
  }
  await clock.advanceTo(120_000);
  return { fetches, exhaustedAt, clock, poller };
}

describeInMonorepo('challenge poller: shared scenarios', () => {
  it('uses the shared interval and bound', () => {
    expect([VECTORS.poller.intervalMs, VECTORS.poller.maxPolls]).toEqual([POLL_INTERVAL_MS, POLL_MAX]);
  });

  it.each(VECTORS.poller.scenarios.map((s) => [s.name, s] as const))('%s', async (_name, scenario) => {
    const { fetches, exhaustedAt, clock, poller } = await run(scenario);
    expect(fetches).toEqual(scenario.fetchAtMs);
    expect(exhaustedAt.length > 0).toBe(scenario.exhausted);
    if (scenario.exhaustedAtMs) expect(exhaustedAt).toEqual(scenario.exhaustedAtMs);
    // One chain at most, and nothing left behind once it is over.
    expect(clock.pending()).toBe(0);
    expect(poller.running()).toBe(false);
  });
});

describe('challenge poller', () => {
  it('never overlaps ticks: the next waits for the previous to resolve', async () => {
    const clock = createFakeClock();
    let inFlight = 0;
    let most = 0;
    const poller = createChallengePoller({
      tick: async () => {
        inFlight += 1;
        most = Math.max(most, inFlight);
        await clock.sleep(5000);
        inFlight -= 1;
        return 'continue';
      },
      onExhausted: () => undefined,
      timers: clock.timers,
    });
    poller.start('c1');
    await clock.advanceTo(200_000);
    expect(most).toBe(1);
  });

  it('stop clears the pending timer', async () => {
    const clock = createFakeClock();
    const poller = createChallengePoller({ tick: async () => 'continue', onExhausted: () => undefined, timers: clock.timers });
    poller.start('c1');
    expect(clock.pending()).toBe(1);
    poller.stop();
    expect(clock.pending()).toBe(0);
  });

  it('counts a throwing tick as a poll and carries on', async () => {
    const clock = createFakeClock();
    let calls = 0;
    let exhausted = false;
    const poller = createChallengePoller({
      tick: async () => {
        calls += 1;
        throw new TypeError('Failed to fetch');
      },
      onExhausted: () => {
        exhausted = true;
      },
      timers: clock.timers,
    });
    poller.start('c1');
    await clock.advanceTo(60_000);
    expect([calls, exhausted]).toEqual([POLL_MAX, true]);
  });
});
