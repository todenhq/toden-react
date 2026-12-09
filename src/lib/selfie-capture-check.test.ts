import { describe, expect, it } from 'vitest';
import {
  MAX_FORCED_SELFIE_RETAKES,
  selfieProblemMessage,
  selfieRetakeAdvice,
  selfieRetakeReason,
} from './selfie-capture-check';

describe('selfieRetakeAdvice', () => {
  it('asks nothing of a selfie the comparison can read, or when the check could not answer', () => {
    expect(selfieRetakeAdvice({ face: true, usable: true, problem: null }, 0)).toBeNull();
    expect(selfieRetakeAdvice({ face: null, usable: null, problem: null }, 0)).toBeNull();
    expect(selfieRetakeAdvice(null, 0)).toBeNull();
  });

  it('holds Continue back when no face could be read, until the retakes run out', () => {
    expect(selfieRetakeAdvice({ face: false, usable: false, problem: 'no_face' }, 0)).toEqual({ problem: 'no_face', canContinue: false });
    expect(selfieRetakeAdvice({ face: false, usable: false, problem: 'no_face' }, MAX_FORCED_SELFIE_RETAKES)).toEqual({ problem: 'no_face', canContinue: true });
  });

  it('asks for a retake of a blurry, dark or distant face, with Continue anyway', () => {
    for (const problem of ['blurry', 'dark', 'small'] as const) {
      expect(selfieRetakeAdvice({ face: true, usable: false, problem }, 0)).toEqual({ problem, canContinue: true });
    }
  });
});

describe('the reason (servers since 2026-12-09)', () => {
  it('reads no colour from the reason, ahead of the old problem it answers for older SDKs', () => {
    const colourless = { face: true, usable: false, problem: 'dark' as const, colour: false, reason: 'no_colour' };
    expect(selfieRetakeReason(colourless)).toBe('no_colour');
    expect(selfieRetakeAdvice(colourless, 0)).toEqual({ problem: 'no_colour', canContinue: false });
    expect(selfieRetakeAdvice(colourless, MAX_FORCED_SELFIE_RETAKES)).toEqual({ problem: 'no_colour', canContinue: true });
  });

  it('falls back to the problem for a reason it does not know', () => {
    expect(selfieRetakeAdvice({ face: true, usable: false, problem: 'blurry', reason: 'something_new' }, 0)).toEqual({
      problem: 'blurry',
      canContinue: true,
    });
  });

  it('reads the problem as before when there is no reason', () => {
    expect(selfieRetakeReason({ face: true, usable: false, problem: 'small' })).toBe('small');
    expect(selfieRetakeReason({ face: true, usable: true, problem: null, colour: true, reason: null })).toBeNull();
  });

  it('follows the reason when it names one of the four problems', () => {
    expect(selfieRetakeReason({ face: false, usable: false, problem: 'dark', reason: 'no_face' })).toBe('no_face');
  });

  it('says the black and white sentence for no colour', () => {
    expect(selfieProblemMessage('no_colour')).toBe(
      'Your camera is showing a black and white picture. Turn on a light, or switch to another camera.',
    );
  });
});

describe('selfieProblemMessage', () => {
  it('says what to do, in the catalogue’s words', () => {
    expect(selfieProblemMessage('no_face')).toMatch(/could not see your face/);
    expect(selfieProblemMessage('dark')).toMatch(/brighter/);
    expect(selfieProblemMessage('blurry', (key) => `[${key}]`)).toBe('[presence.check.blurry]');
  });
});
