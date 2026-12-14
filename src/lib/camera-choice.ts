// The document camera's "Select camera" list, and the camera the person chose.
//
// A laptop can offer several cameras: its built-in one, a second webcam, and a
// phone used as a webcam (an iPhone Continuity Camera shows up as "<name>'s
// iPhone Camera"). The browser picks one; the person may want another, so the
// document camera lists them by the browser's own names and opens the one
// picked. The pick is kept for the browser session (sessionStorage), by the
// browser's device id (random per site, never sent anywhere), and preferred
// the next time the document camera opens.

import type { CameraDevice } from './camera-switch';

/** The part of a MediaDeviceInfo the list reads. */
export interface LabelledCameraDevice extends CameraDevice {
  label: string;
}

/** One row of the camera list. */
export interface CameraOption {
  deviceId: string;
  label: string;
}

const STORAGE_KEY = 'myaza-kyc-chosen-camera';

/**
 * PURE. Every video input that can be opened by id, named by its label. A
 * camera without one (labels are empty until the camera is allowed) is named
 * by `fallbackLabel` with its place in the list, counted from 1.
 */
export function cameraOptions(
  devices: readonly LabelledCameraDevice[],
  fallbackLabel: (n: number) => string,
): CameraOption[] {
  return devices
    .filter((d) => d.kind === 'videoinput' && d.deviceId)
    .map((d, i) => ({ deviceId: d.deviceId, label: readableLabel(d.label) || fallbackLabel(i + 1) }));
}

/**
 * PURE. A camera's label without the USB vendor and product code some
 * browsers add, "FaceTime HD Camera (3A71:F4B5)" read as "FaceTime HD
 * Camera": a code means nothing to the person choosing.
 */
export function readableLabel(label: string): string {
  return label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '').trim();
}

/** PURE. Whether the person has a real choice: two cameras or more. */
export function offersCameraChoice(options: readonly CameraOption[]): boolean {
  return options.length > 1;
}

/**
 * PURE. The remembered camera to open first, or null to let the browser pick.
 *
 * Before the camera is allowed the browser lists no device ids, so there is
 * nothing to check the remembered one against and it is tried as it is (a
 * refusal falls back to the usual pick). Once ids are listed, a remembered
 * camera that is no longer attached is not tried.
 */
export function rememberedCameraToOpen(
  remembered: string | null,
  devices: readonly CameraDevice[],
): string | null {
  if (!remembered) return null;
  const ids = devices.filter((d) => d.kind === 'videoinput' && d.deviceId).map((d) => d.deviceId);
  if (ids.length === 0) return remembered;
  return ids.includes(remembered) ? remembered : null;
}

/** The camera the person chose earlier in this browser session, if any. */
export function readChosenCamera(): string | null {
  try {
    return window.sessionStorage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null; // Storage can be blocked; the browser's own pick stands.
  }
}

/** Remembers the camera the person chose, for the rest of the session. */
export function writeChosenCamera(deviceId: string): void {
  try {
    window.sessionStorage?.setItem(STORAGE_KEY, deviceId);
  } catch {
    /* not worth failing a capture over */
  }
}

/** Forgets the chosen camera (it could not be opened). */
export function forgetChosenCamera(): void {
  try {
    window.sessionStorage?.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
