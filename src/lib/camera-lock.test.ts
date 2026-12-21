import { describe, it, expect } from 'vitest';
import { holdCameraSteady, lockConstraints } from './camera-lock';

describe('holding the camera steady', () => {
  it('locks what the camera can lock', () => {
    const caps = { exposureMode: ['continuous', 'manual'] as const, whiteBalanceMode: ['continuous', 'manual'] as const };
    expect(lockConstraints({ exposureMode: [...caps.exposureMode], whiteBalanceMode: [...caps.whiteBalanceMode] }, true)).toEqual({
      exposureMode: 'manual',
      whiteBalanceMode: 'manual',
    });
  });

  it('hands both back afterwards', () => {
    expect(lockConstraints({ exposureMode: ['continuous', 'manual'], whiteBalanceMode: ['continuous', 'manual'] }, false)).toEqual({
      exposureMode: 'continuous',
      whiteBalanceMode: 'continuous',
    });
  });

  it('leaves alone what it could not release again', () => {
    expect(lockConstraints({ exposureMode: ['manual'], whiteBalanceMode: ['continuous', 'manual'] }, true)).toEqual({
      whiteBalanceMode: 'manual',
    });
  });

  it('pins the values the camera is on now, so going manual does not jump', () => {
    const caps = { exposureMode: ['continuous', 'manual'] as ('continuous' | 'manual')[], whiteBalanceMode: ['continuous', 'manual'] as ('continuous' | 'manual')[], exposureTime: { min: 1, max: 1000 }, colorTemperature: { min: 2800, max: 7500 } };
    expect(lockConstraints(caps, true, { exposureTime: 156, colorTemperature: 4600 })).toEqual({
      exposureMode: 'manual',
      exposureTime: 156,
      whiteBalanceMode: 'manual',
      colorTemperature: 4600,
    });
    expect(lockConstraints(caps, false, { exposureTime: 156, colorTemperature: 4600 })).toEqual({
      exposureMode: 'continuous',
      whiteBalanceMode: 'continuous',
    });
  });

  it('asks for nothing from a camera that offers nothing (Safari)', () => {
    expect(lockConstraints({}, true)).toEqual({});
  });
});

// The React Native and Flutter SDKs waited with no limit for the camera to
// lock, and an iPhone that never answered kept the flash from starting
// (2026-12-21). The browser is held to the same limit.
describe('a camera that is slow to lock', () => {
  /** A video element whose one track locks when `answer` settles, counting the hand-backs. */
  function cameraWith(answer: Promise<void>) {
    const calls: unknown[] = [];
    const track = {
      readyState: 'live',
      getCapabilities: () => ({ exposureMode: ['manual', 'continuous'] }),
      getSettings: () => ({}),
      applyConstraints: (c: unknown) => {
        calls.push(c);
        return calls.length === 1 ? answer : Promise.resolve();
      },
    };
    // The node test runner has no MediaStream; a minimal stand-in the lock's instanceof check accepts.
    class FakeStream {
      getVideoTracks() {
        return [track];
      }
    }
    (globalThis as { MediaStream?: unknown }).MediaStream ??= FakeStream;
    const stream = Object.assign(Object.create((globalThis as unknown as { MediaStream: { prototype: object } }).MediaStream.prototype), { getVideoTracks: () => [track] });
    const video = { srcObject: stream } as unknown as HTMLVideoElement;
    /** How many times the lock was handed back. */
    const handedBack = () => calls.length - 1;
    return { video, handedBack };
  }

  it('never waits past its limit, so the flash still starts', async () => {
    const { video } = cameraWith(new Promise<void>(() => {}));
    const started = Date.now();
    await holdCameraSteady(video, 30);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('hands back a lock that lands after the flash has gone ahead, once both have happened', async () => {
    let land = () => {};
    const { video, handedBack } = cameraWith(new Promise<void>((resolve) => { land = resolve; }));
    const release = await holdCameraSteady(video, 20);
    release();
    expect(handedBack()).toBe(0);
    land();
    await new Promise((r) => setTimeout(r, 0));
    expect(handedBack()).toBe(1);
  });

  it('holds and hands back a camera that answers in time', async () => {
    const { video, handedBack } = cameraWith(Promise.resolve());
    const release = await holdCameraSteady(video, 200);
    release();
    expect(handedBack()).toBe(1);
  });
});
