import { describe, expect, it } from 'vitest';
import { seededPhone } from './ContactVerificationStep';

// The phone step opens on the number the organisation passed at session start
// (userData.phone, 2026-11-30). Synthetic numbers.
describe('the phone step opens on the number it was given', () => {
  it('takes an international number as ready to send', () => {
    expect(seededPhone('+2348012345678')).toEqual({ e164: '+2348012345678', isValid: true });
  });
  it('opens empty on nothing, and on a number that cannot be read', () => {
    expect(seededPhone(undefined)).toEqual({ e164: '', isValid: false });
    expect(seededPhone('not a number')).toEqual({ e164: '', isValid: false });
  });
});
