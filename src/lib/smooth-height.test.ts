import { describe, expect, it } from 'vitest';
import { shouldGlide } from './smooth-height';

describe('shouldGlide', () => {
  it('does not glide the first measurement (the window opening)', () => {
    expect(shouldGlide(null, 480)).toBe(false);
  });
  it('glides a step that is taller or shorter', () => {
    expect(shouldGlide(480, 620)).toBe(true);
    expect(shouldGlide(620, 480)).toBe(true);
  });
  it('ignores a change of a pixel or so', () => {
    expect(shouldGlide(480, 481)).toBe(false);
  });
});
