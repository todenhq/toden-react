import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  readableLabel,
  cameraOptions,
  forgetChosenCamera,
  offersCameraChoice,
  readChosenCamera,
  rememberedCameraToOpen,
  writeChosenCamera,
} from './camera-choice';

const LAPTOP = [
  { kind: 'audioinput', deviceId: 'mic', label: 'MacBook Microphone' },
  { kind: 'videoinput', deviceId: 'built-in', label: 'FaceTime HD Camera' },
  { kind: 'videoinput', deviceId: 'phone', label: 'Example iPhone Camera' },
  { kind: 'audiooutput', deviceId: 'speaker', label: 'MacBook Speakers' },
];

const numbered = (n: number) => `Camera ${n}`;

describe('the camera list', () => {
  it('lists every video input by the name the browser gives it, in its order', () => {
    expect(cameraOptions(LAPTOP, numbered)).toEqual([
      { deviceId: 'built-in', label: 'FaceTime HD Camera' },
      { deviceId: 'phone', label: 'Example iPhone Camera' },
    ]);
  });

  it('names a camera without a label by its place in the list', () => {
    const unnamed = [
      { kind: 'videoinput', deviceId: 'a', label: '' },
      { kind: 'videoinput', deviceId: 'b', label: '  ' },
    ];
    expect(cameraOptions(unnamed, numbered).map((c) => c.label)).toEqual(['Camera 1', 'Camera 2']);
  });

  it('leaves out a camera that cannot be opened by id (listed before access is allowed)', () => {
    expect(cameraOptions([{ kind: 'videoinput', deviceId: '', label: '' }], numbered)).toEqual([]);
  });

  it('offers a choice only with two cameras or more', () => {
    expect(offersCameraChoice(cameraOptions(LAPTOP, numbered))).toBe(true);
    expect(offersCameraChoice(cameraOptions(LAPTOP.slice(0, 2), numbered))).toBe(false);
    expect(offersCameraChoice([])).toBe(false);
  });
});

describe('the remembered camera', () => {
  it('is opened first while it is still attached', () => {
    expect(rememberedCameraToOpen('phone', LAPTOP)).toBe('phone');
  });

  it('is not tried once it is gone', () => {
    expect(rememberedCameraToOpen('unplugged', LAPTOP)).toBeNull();
  });

  it('is tried as it is before the browser lists any ids', () => {
    expect(rememberedCameraToOpen('phone', [{ kind: 'videoinput', deviceId: '' }])).toBe('phone');
  });

  it('leaves the pick to the browser when nothing was chosen', () => {
    expect(rememberedCameraToOpen(null, LAPTOP)).toBeNull();
  });
});

describe('remembering the choice for the session', () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the pick and forgets it on request', () => {
    expect(readChosenCamera()).toBeNull();
    writeChosenCamera('phone');
    expect(readChosenCamera()).toBe('phone');
    forgetChosenCamera();
    expect(readChosenCamera()).toBeNull();
  });

  it('carries on without memory when storage is blocked', () => {
    vi.stubGlobal('window', {
      get sessionStorage(): Storage {
        throw new Error('blocked');
      },
    });
    expect(() => writeChosenCamera('phone')).not.toThrow();
    expect(readChosenCamera()).toBeNull();
  });
});

describe('a camera name as the picker shows it', () => {
  it('drops the vendor and product code a browser adds', () => {
    expect(readableLabel('FaceTime HD Camera (3A71:F4B5)')).toBe('FaceTime HD Camera');
    expect(readableLabel('USB Camera (05ac:8514) ')).toBe('USB Camera');
  });

  it('keeps every other bracket and the rest of the name', () => {
    expect(readableLabel('Desk View Camera')).toBe('Desk View Camera');
    expect(readableLabel('Camera (Built-in)')).toBe('Camera (Built-in)');
  });
});
