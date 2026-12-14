import { describe, expect, it } from 'vitest';
import { createFakeClock } from '../__tests__/fake-clock';
import { createChallengePoller, MAX_CONSECUTIVE_POLL_SKIPS, POLL_INTERVAL_MS, type PollTick } from './challenge-poller';

// A poll that skips because another request is out reschedules at most five
// times in a row; the sixth skip in a row counts as a used poll, so a request
// that never ends cannot keep the poll chain alive for ever (round 5,
// decision 5, M5-SEC5-03). Any poll that did run starts the count again.

function chain(ticks: PollTick[] | 'skip', maxPolls = 10) {
  const clock = createFakeClock();
  const ticked: number[] = [];
  const exhaustedAt: number[] = [];
  const queue = Array.isArray(ticks) ? [...ticks] : null;
  const poller = createChallengePoller({
    tick: async () => {
      ticked.push(clock.now());
      return queue ? (queue.shift() ?? 'stop') : 'skip';
    },
    onExhausted: () => void exhaustedAt.push(clock.now()),
    maxPolls,
    timers: clock.timers,
  });
  poller.start('code_1');
  return { clock, ticked, exhaustedAt, poller };
}

describe('consecutive poll skips', () => {
  it('are at most five, the shared constant', () => {
    expect(MAX_CONSECUTIVE_POLL_SKIPS).toBe(5);
  });

  it('a request that never ends exhausts the poll: six skips make one used poll, ten polls end it', async () => {
    const { clock, ticked, exhaustedAt, poller } = chain('skip');
    await clock.advanceTo(400_000);
    expect(ticked).toHaveLength(60);
    expect(exhaustedAt).toEqual([60 * POLL_INTERVAL_MS]);
    expect([clock.pending(), poller.running()]).toEqual([0, false]);
  });

  it('the fifth skip still reschedules and the sixth is the first one counted', async () => {
    const { clock, ticked, exhaustedAt } = chain('skip', 1);
    await clock.advanceTo(5 * POLL_INTERVAL_MS);
    expect([ticked.length, exhaustedAt.length]).toEqual([5, 0]);
    await clock.advanceTo(6 * POLL_INTERVAL_MS);
    expect([ticked.length, exhaustedAt]).toEqual([6, [6 * POLL_INTERVAL_MS]]);
  });

  it('a poll that ran starts the run of skips again', async () => {
    const { clock, ticked, exhaustedAt } = chain(['skip', 'skip', 'skip', 'continue', 'skip', 'skip', 'skip', 'continue'], 2);
    await clock.advanceTo(100_000);
    expect(ticked).toHaveLength(8);
    expect(exhaustedAt).toEqual([8 * POLL_INTERVAL_MS]);
  });

  it('a new key starts a new run: five banked skips do not carry to the next code', async () => {
    const { clock, ticked, exhaustedAt, poller } = chain('skip', 1);
    await clock.advanceTo(5 * POLL_INTERVAL_MS);
    expect(ticked).toHaveLength(5);
    poller.start('code_2');
    const restartedAt = clock.now();
    await clock.advanceTo(restartedAt + 5 * POLL_INTERVAL_MS);
    expect([ticked.length, exhaustedAt]).toEqual([10, []]);
    await clock.advanceTo(restartedAt + 6 * POLL_INTERVAL_MS);
    expect(exhaustedAt).toEqual([restartedAt + 6 * POLL_INTERVAL_MS]);
  });

  it('the same key keeps the run across a restart: three banked skips leave two free ones', async () => {
    const { clock, ticked, exhaustedAt, poller } = chain('skip', 1);
    await clock.advanceTo(3 * POLL_INTERVAL_MS);
    expect(ticked).toHaveLength(3);
    poller.start('code_1');
    const restartedAt = clock.now();
    await clock.advanceTo(restartedAt + 2 * POLL_INTERVAL_MS);
    expect([ticked.length, exhaustedAt]).toEqual([5, []]);
    await clock.advanceTo(restartedAt + 3 * POLL_INTERVAL_MS);
    expect(exhaustedAt).toEqual([restartedAt + 3 * POLL_INTERVAL_MS]);
  });
});
