import { afterEach, describe, expect, it } from 'vitest';
import {
  colourlessCameras,
  markColourlessCamera,
  pickOtherCamera,
  resetColourlessCameras,
  videoInputs,
} from './camera-switch';

const cam = (deviceId: string, kind = 'videoinput') => ({ kind, deviceId });

describe('pickOtherCamera', () => {
  const devices = [cam('mic', 'audioinput'), cam('ir'), cam('rgb'), cam('usb')];

  it('opens the next camera, never the one in use', () => {
    expect(pickOtherCamera(devices, 'ir', new Set())).toBe('rgb');
    expect(pickOtherCamera(devices, 'usb', new Set())).toBe('ir');
  });

  it('skips a camera already found without colour', () => {
    expect(pickOtherCamera(devices, 'usb', new Set(['ir']))).toBe('rgb');
  });

  it('still goes round when every other camera lacks colour', () => {
    expect(pickOtherCamera(devices, 'ir', new Set(['ir', 'rgb', 'usb']))).toBe('rgb');
  });

  it('has nothing to offer with a single camera', () => {
    expect(pickOtherCamera([cam('ir'), cam('mic', 'audioinput')], 'ir', new Set())).toBeNull();
  });

  it('picks the first usable camera when the current one is unknown', () => {
    expect(pickOtherCamera(devices, undefined, new Set(['ir']))).toBe('rgb');
  });

  it('ignores inputs without an id (before permission is given)', () => {
    expect(videoInputs([cam(''), cam('a'), cam('b', 'audioinput')])).toEqual(['a']);
  });
});

describe('the colourless cameras', () => {
  afterEach(resetColourlessCameras);

  it('are remembered by id, and an absent id is ignored', () => {
    markColourlessCamera('ir');
    markColourlessCamera(undefined);
    expect([...colourlessCameras()]).toEqual(['ir']);
  });
});
