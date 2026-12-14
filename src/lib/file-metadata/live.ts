// A live camera capture has no EXIF (a browser frame carries none), so its
// details are what the capture knows: the camera track's resolution and frame
// rate, noted per role as the camera opens (as lib/capture-cameras.ts notes
// its name), and the moment of capture.
import type { CameraRole } from '../capture-cameras';
import { compactFileMetadata, localIsoWithOffset, type FileMetadataValues } from './types';

interface TrackFacts {
  frameWidth?: number;
  frameHeight?: number;
  frameRate?: number;
}

const settings: Partial<Record<CameraRole, TrackFacts>> = {};

/** Notes the resolution and frame rate of the camera just opened for a role. Never throws. */
export function noteCameraSettings(role: CameraRole, track: MediaStreamTrack): void {
  try {
    const s = track.getSettings?.() ?? {};
    settings[role] = { frameWidth: s.width, frameHeight: s.height, frameRate: s.frameRate };
  } catch {
    delete settings[role];
  }
}

/** The details of a capture taken now with the role's camera. */
export function liveCaptureMetadata(role: CameraRole, at: Date = new Date()): FileMetadataValues | null {
  return compactFileMetadata({ capture: { ...settings[role], takenAt: localIsoWithOffset(at) } });
}

/** Forgets every camera's settings (a new session). */
export function resetCameraSettings(): void {
  delete settings.face;
  delete settings.document;
}
