import { describe, expect, it, vi } from 'vitest';

vi.mock('../utils/device-metadata', () => ({
  /** The browser's own block. */
  collectWebDeviceMetadata: () => ({ sdkType: 'web', device: { type: 'mobile' } }),
}));
vi.mock('./fingerprint', () => ({
  /** A fingerprint with the clock and screen Core needs at a decline. */
  collectFingerprint: () => ({ deviceId: 'dev_1', components: { timezone: 'Africa/Luanda', screen: { width: 390, height: 844, colorDepth: 24, pixelRatio: 3 } } }),
}));

const { sessionStartDevice } = await import('./session-start-device');

// A session declined before it submits never sends its fingerprint with a
// submission, so /session/start carries it (Core session-decline/report.ts).
describe('the session start device block', () => {
  it('carries the fingerprint by default', () => {
    expect(sessionStartDevice(undefined)).toEqual({
      sdkType: 'web', device: { type: 'mobile' },
      fingerprint: { deviceId: 'dev_1', components: { timezone: 'Africa/Luanda', screen: { width: 390, height: 844, colorDepth: 24, pixelRatio: 3 } } },
    });
  });

  it('carries none when the mount turns Device Intelligence off', () => {
    expect(sessionStartDevice(false)).toEqual({ sdkType: 'web', device: { type: 'mobile' } });
  });
});
