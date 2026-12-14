// Which camera took each capture, sent to the server as the upload's `camera`
// field: the readable name (lib/camera-name.ts) of the camera last opened for
// that kind of capture in this session.
//
// Kept by role, never as "the last camera": uploads can run at submit, after
// another camera opened, so a document's photo must not take the selfie
// camera's name. Two roles:
//   face      the camera facing the person for the face check (selfie, liveness recording);
//   document  the document camera (ID sides and their recordings, proof of
//             address, address, supporting and company document photos, and
//             the silent frames, which the web takes from the document camera
//             when it faces the person).
// An upload from a file, a signature or a Sandbox sample has no camera, so it
// never carries one.

import type { MediaUploadType, UploadOptions } from '../services/api';
import { browserCameraName, normaliseCameraName } from './camera-name';

export type CameraRole = 'face' | 'document';

const opened: Partial<Record<CameraRole, string>> = {};

/** Notes the camera just opened for a role, by its raw label. A camera without a usable name clears the role. */
export function noteCameraOpened(role: CameraRole, rawLabel: string | null | undefined): void {
  const name = browserCameraName(rawLabel);
  if (name) opened[role] = name;
  else delete opened[role];
}

/** The name of the camera last opened for a role in this session, if known. */
export function cameraOpenedFor(role: CameraRole): string | undefined {
  return opened[role];
}

/**
 * PURE. Which camera took an upload of this type, by role, or null when it
 * came from no camera: a Sandbox sample, a file the person picked, or a type
 * the SDK never captures live unless it says so (`capture: 'camera'`).
 */
export function uploadCameraRole(type: MediaUploadType, opts: Pick<UploadOptions, 'capture' | 'sampleId'> = {}): CameraRole | null {
  if (opts.sampleId || opts.capture === 'upload') return null;
  if (type === 'selfie' || type === 'liveness_video') return 'face';
  if (type === 'document_front_video' || type === 'document_back_video' || type === 'silent_capture') return 'document';
  return opts.capture === 'camera' ? 'document' : null;
}

/** The camera name an upload carries: the caller's own, else its role's; undefined when none applies or none is known. */
export function uploadCamera(type: MediaUploadType, opts: UploadOptions = {}): string | undefined {
  const role = uploadCameraRole(type, opts);
  if (!role) return undefined;
  return normaliseCameraName(opts.camera) ?? cameraOpenedFor(role);
}

/** Forgets every camera (a new session). */
export function resetCaptureCameras(): void {
  delete opened.face;
  delete opened.document;
}
