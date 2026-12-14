// node:fs / node:path are declared in node-builtins.d.ts (no @types/node here).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../i18n')>();
  return { ...actual, useText: () => actual.defaultText };
});

import { afterCheckPassedHold, CHECK_PASSED_HOLD_MS } from '../hooks/useCheckPassedHold';
import { SubmittingScreen } from './SubmittedScreens';
import { DocumentHandover } from './DocumentHandover';

const SRC = join(new URL('..', import.meta.url).pathname);
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

// The checking screens (document and selfie) used to cut to the next step the
// moment the check said yes. A pass now shows the selfie's green captured tick,
// holds it, then moves on; a failed check keeps the review.
describe('the passed check hold', () => {
  afterEach(() => vi.useRealTimers());

  it('pauses on the tick long enough for the person to take in that it passed', () => {
    expect(CHECK_PASSED_HOLD_MS).toBe(1600);
  });

  it('moves on only once the hold is over', () => {
    vi.useFakeTimers();
    const next = vi.fn();
    afterCheckPassedHold(next);
    vi.advanceTimersByTime(CHECK_PASSED_HOLD_MS - 1);
    expect(next).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('does not move on when the step goes away in the middle of the hold', () => {
    vi.useFakeTimers();
    const next = vi.fn();
    const cancel = afterCheckPassedHold(next);
    cancel();
    vi.advanceTimersByTime(CHECK_PASSED_HOLD_MS * 2);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('the checking screen', () => {
  it('shows the loader while the check runs, with a quiet live region', () => {
    const html = renderToStaticMarkup(<SubmittingScreen title='Checking your selfie' description='x' />);
    expect(html).toContain('animate-spin');
    expect(html).not.toContain('data-check-passed');
    expect(html).toContain('<span role="status" class="sr-only"></span>');
  });

  it('turns the loader into the selfie\'s own captured tick, the same badge at the same size', () => {
    const html = renderToStaticMarkup(<SubmittingScreen title='Checking your selfie' description='x' passed />);
    expect(html).not.toContain('animate-spin');
    expect(html).not.toContain('animate-pulse-ring');
    expect(html).toContain('data-check-passed');
    // The same 72px solid badge, white tick and pop as viewfinder/CapturedTick.
    expect(html).toContain('captured-tick-badge');
    expect(html).toContain('style="width:72px;height:72px"');
    expect(html).toContain('<svg width="36" height="36"');
    expect(html).toContain('bg-[var(--verification-success,#0DA211)]');
    expect(html).toContain('d="M5 13l4 4L19 7"');
    const captured = read('components/viewfinder/CapturedTick.tsx');
    expect(captured).toContain('captured-tick-badge flex h-[72px] w-[72px]');
    expect(captured).toContain('d="M5 13l4 4L19 7"');
  });

  it('keeps the loader and the tick in one box, so nothing under them moves', () => {
    for (const passed of [false, true]) {
      const html = renderToStaticMarkup(<SubmittingScreen title='Checking your selfie' description='x' passed={passed} />);
      expect(html).toContain('relative flex h-20 w-20 items-center justify-center');
    }
  });

  it('announces the pass to a screen reader with the existing "Done"', () => {
    const html = renderToStaticMarkup(<SubmittingScreen title='Checking your selfie' description='x' passed />);
    expect(html).toContain('<span role="status" class="sr-only">Done</span>');
  });

  it('says, with the tick, that the passport was checked and its photos uploaded', () => {
    const checking = renderToStaticMarkup(<DocumentHandover retryInfo={null} documentName='Passport' />);
    expect(checking).toContain('Checking your passport');
    const html = renderToStaticMarkup(<DocumentHandover retryInfo={null} documentName='Passport' passed />);
    expect(html).toContain('Your passport looks good');
    expect(html).toContain('Your photos are uploaded and checked.');
    expect(html).not.toContain('Checking your passport');
    expect(html).toContain('data-check-passed');
  });

  it('fades the tick in without the pop under reduced motion', () => {
    const css = read('styles/camera.css');
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/\.verification-root \.captured-tick-badge\s*\{[^}]*animation: captured-tick-wash/);
  });
});

describe('the steps that hold', () => {
  it('holds the document handover on a pass, and the review Continue goes at once', () => {
    const step = read('steps/DocumentCaptureStep.tsx');
    expect(step).toContain('if (handingOver) checkPassed.pass(advance);');
    expect(step).toContain('passed={checkPassed.passed}');
  });

  it('holds a fresh selfie on a pass, and a restored one moves on at once', () => {
    const step = read('steps/LivenessStep.tsx');
    expect(step).toContain('holdPassed: !restoredSelfie && !!preview');
    expect(step).toContain('passed={selfiePassed}');
    // The checking screen stays up through the hold rather than flashing the hand-over.
    expect(step).toMatch(/checkPending \|\| selfieCheck === 'idle' \|\| selfiePassed/);
  });
});

describe('a finished screen', () => {
  it('ends a success on the same solid tick, at 88; declined keeps the soft ringed badge', () => {
    const screens = read('steps/SubmittedScreens.tsx');
    expect(screens).toMatch(/tone === 'success' \? \(\s*<CheckPassedMark size=\{88\} \/>/);
  });
});
