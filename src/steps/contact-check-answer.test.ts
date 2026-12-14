import { describe, expect, it } from 'vitest';
import { VerificationApiError } from '../services/api';
import { initialEngineState } from '../lib/contact-engine-state';
import type { EngineState } from '../lib/contact-engine-types';
import { checkFailureAction } from './contact-check-answer';

// What a failed check means for the step (round 4, decision 1; QA3-05): the
// mode and the code on screen are read when the answer lands.

const usedUp = new VerificationApiError('used up', 400, 'invalid_code', { attemptsRemaining: 0 });
const tooMany = new VerificationApiError('too many', 429, 'too_many_attempts', {});
const wrong = new VerificationApiError('wrong', 400, 'invalid_code', { attemptsRemaining: 2 });
const engine = (codeEpoch: number): EngineState => ({ ...initialEngineState, mode: 'engine', challengeId: 'c1', codeEpoch });
const legacy: EngineState = { ...initialEngineState, challengeId: 'c1', codeEpoch: 2 };

describe('checkFailureAction', () => {
  it.each([
    ['a used-up answer for an older code', usedUp, engine(2), 1, 'staleUsedUp'],
    ['too_many_attempts for an older code', tooMany, engine(3), 1, 'staleUsedUp'],
    ['a used-up answer for the code on screen', usedUp, engine(2), 2, 'engineUsedUp'],
    ['a used-up answer once the engine went legacy', usedUp, legacy, 1, 'other'],
    ['a wrong code with attempts left, older code', wrong, engine(2), 1, 'other'],
    ['a network failure', new TypeError('Failed to fetch'), engine(2), 1, 'other'],
  ] as const)('%s: %s', (_case, err, live, checkedEpoch, action) => {
    expect(checkFailureAction(err, live, checkedEpoch)).toBe(action);
  });

  it('an engine with no challenge is not engine mode', () => {
    expect(checkFailureAction(usedUp, { ...engine(2), challengeId: null }, 2)).toBe('other');
  });
});
