import { collectWebDeviceMetadata } from '../utils/device-metadata';
import { collectFingerprint } from './fingerprint';

// The device block /session/start carries. Until 2026-12-18 it was the browser
// alone, and the fingerprint (the install id, the clock's time zone, the screen,
// the languages) went up only with the submission. A session declined before it
// submits (the liveness limit, a used-up code) never sends one, so its Device &
// Network Intelligence report had the network and nothing of the device. The
// fingerprint now rides the session start too, so Core can analyse the device
// at a decline. A mount that turns Device Intelligence off sends none, as at
// submission (Core also drops it for a workflow that does not analyse devices).

/** The browser, and its fingerprint unless Device Intelligence is off. */
export function sessionStartDevice(deviceIntelligence: boolean | undefined): Record<string, unknown> {
  const base = collectWebDeviceMetadata() as unknown as Record<string, unknown>;
  if (deviceIntelligence === false) return base;
  const fingerprint = collectFingerprint();
  return fingerprint ? { ...base, fingerprint } : base;
}
