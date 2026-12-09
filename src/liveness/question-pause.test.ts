import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ChallengeDeadline, questionResume } from './question-pause';

// The liveness check while "Leave verification?" is up (user request
// 2026-11-29). The question opens over the liveness camera; before, the
// challenge's deadline kept running underneath it and frames kept being
// judged, so someone who stopped to read it came back to "Time's up", a failed
// check that counts against maxLivenessAttempts, and a Leave after that had
// already recorded one. Now nothing timed runs while it is up, Keep going
// restarts the current challenge with a full clock, and Leave records nothing.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

describe("the challenge's deadline", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('does not run out while the question is up', () => {
    const deadline = new ChallengeDeadline();
    const timeout = vi.fn();
    deadline.start(8000, timeout);
    vi.advanceTimersByTime(5000);
    deadline.pause();
    vi.advanceTimersByTime(60_000);
    expect(timeout).not.toHaveBeenCalled();
    // The next challenge, starting under the question, waits for it too.
    deadline.start(8000, timeout);
    vi.advanceTimersByTime(60_000);
    expect(timeout).not.toHaveBeenCalled();
    expect(deadline.running).toBe(false);
  });

  it('Keep going gives the challenge its full clock again', () => {
    const deadline = new ChallengeDeadline();
    const timeout = vi.fn();
    deadline.start(8000, timeout);
    vi.advanceTimersByTime(7000);
    deadline.pause();
    vi.advanceTimersByTime(30_000);
    deadline.resume();
    deadline.start(8000, timeout);
    vi.advanceTimersByTime(7999);
    expect(timeout).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(timeout).toHaveBeenCalledTimes(1);
  });

  it('Leave records no failed attempt: the step goes with the clock stopped', () => {
    const deadline = new ChallengeDeadline();
    const timeout = vi.fn();
    deadline.start(8000, timeout);
    deadline.pause();
    deadline.clear(); // the step unmounts as the modal closes
    vi.advanceTimersByTime(120_000);
    expect(timeout).not.toHaveBeenCalled();
  });
});

describe('what Keep going does', () => {
  it('restarts the current challenge, the ready pause or the capture, never a failure', () => {
    expect(questionResume({ phase: 'challenge', nextHeld: false })).toBe('restart-challenge');
    expect(questionResume({ phase: 'positioning', nextHeld: false })).toBe('restart-ready');
    expect(questionResume({ phase: 'capturing', nextHeld: false })).toBe('restart-capture');
  });

  it('moves on to a challenge held while it was up', () => {
    expect(questionResume({ phase: 'challenge_passed', nextHeld: true })).toBe('next-challenge');
    expect(questionResume({ phase: 'challenge_passed', nextHeld: false })).toBe('nothing');
  });

  it('leaves a finished or failed check as it is', () => {
    for (const phase of ['loading', 'complete', 'failed'] as const) {
      expect(questionResume({ phase, nextHeld: true })).toBe('nothing');
    }
  });
});

describe('the step under the question', () => {
  const hook = read('hooks/useLiveness.ts');

  it('runs its challenge clock on the deadline the question stops', () => {
    expect(hook).toContain('const deadlineRef = useRef(new ChallengeDeadline());');
    expect(hook).toContain('deadlineRef.current.start(seconds * 1000, () => {');
    expect(hook).toMatch(/if \(paused\) \{\s+if \(pausedRef\.current\) return;\s+pausedRef\.current = true;\s+heldAdvanceRef\.current = null;\s+deadlineRef\.current\.pause\(\);\s+stopSpeaking\(\);/);
  });

  it('judges no frame while it is up, and holds the next challenge', () => {
    expect(hook).toMatch(/if \(pausedRef\.current\) return;\s+updateLivenessProgress\(\);/);
    expect(hook).toMatch(/setTimeout\(\(\) => \{\s+if \(pausedRef\.current\) heldAdvanceRef\.current = advance;\s+else advance\(\);\s+\}, 1800\);/);
  });

  it('cuts a running flash, which runs again from the start, not as its retry', () => {
    expect(hook).toMatch(/if \(flashRunningRef\.current\) \{\s+flashCutRef\.current = flashSessionRef\.current;\s+flashSessionRef\.current\+\+;/);
    expect(hook).toMatch(/if \(flashCutRef\.current === session\) \{\s+flashCutRef\.current = null;[\s\S]*?return;\s+\}\s+const mode = config\?\.mode/);
    expect(hook).toContain("|| !video || pausedRef.current) return;");
  });

  it('is told by the modal, whose question stays "open" after Leave', () => {
    expect(read('steps/LivenessStep.tsx')).toContain('paused: leaveQuestionOpen,');
    const modal = read('components/VerificationModal.tsx');
    expect(modal).toContain('<LeaveQuestionOpenContext.Provider value={askingLeave || leaving}>');
    expect(modal).toMatch(/leftRef\.current = true;\s+setLeaving\(true\);/);
  });

  it('the document camera takes no photo while it is up', () => {
    expect(read('steps/DocumentCaptureStep.tsx')).toContain('holdCapture: !recordedEnough || leaveQuestionOpen || colourHeld,');
  });
});
