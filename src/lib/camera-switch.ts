// Which other camera to open when the one in use shows no colour.
//
// A computer with a face-unlock camera lists two video inputs: the ordinary
// colour camera and an infrared one, and the browser can open the infrared one
// for the selfie (2026-12-09). The colour check (lib/camera-colour.ts) refuses
// that feed; these let the person move to another camera, and keep the SDK
// from opening the same colourless camera again at the next step.
//
// The cameras found without colour are remembered for the page's life, by the
// browser's device id (random per site, never sent anywhere).

/** The part of a MediaDeviceInfo this reads. */
export interface CameraDevice {
  kind: string;
  deviceId: string;
}

const colourless = new Set<string>();

/** Remembers a camera whose feed had no colour. */
export function markColourlessCamera(deviceId: string | null | undefined): void {
  if (deviceId) colourless.add(deviceId);
}

/** The cameras found without colour so far. */
export function colourlessCameras(): ReadonlySet<string> {
  return colourless;
}

/** For tests: forget every camera marked so far. */
export function resetColourlessCameras(): void {
  colourless.clear();
}

/** PURE. The video inputs that can be opened by id. */
export function videoInputs(devices: readonly CameraDevice[]): string[] {
  return devices.filter((d) => d.kind === 'videoinput' && d.deviceId).map((d) => d.deviceId);
}

/**
 * PURE. The camera to open instead of `currentId`: the next one in the
 * browser's list that is not known to lack colour, else simply the next one
 * (so the person can still go round them all), or null when there is no other.
 */
export function pickOtherCamera(
  devices: readonly CameraDevice[],
  currentId: string | null | undefined,
  avoid: ReadonlySet<string>,
): string | null {
  const ids = videoInputs(devices);
  const at = currentId ? ids.indexOf(currentId) : -1;
  // Going round from the one after the current, so repeated switches visit each camera.
  const others = [...ids.slice(at + 1), ...ids.slice(0, Math.max(at, 0))].filter((id) => id !== currentId);
  return others.find((id) => !avoid.has(id)) ?? others[0] ?? null;
}
