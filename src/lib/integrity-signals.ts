import type { PromptTime } from '../liveness/prompt-timeline';
import { browserCameraName } from './camera-name';
import { noteCameraOpened, resetCaptureCameras, type CameraRole } from './capture-cameras';
import { noteCameraSettings, resetCameraSettings } from './file-metadata/live';
// ---------------------------------------------------------------------------
// Capture-integrity signals, collected during the session and attached to the
// submit metadata (deviceMetadata.integrity on the server). Two families:
//
//  - camera: virtual-camera / injection heuristics inspected when the camera
//    stream starts (OBS, ManyCam, emulated devices defeat ANY liveness that
//    trusts the frames — this flags them for review, it never hard-blocks).
//  - liveness: how Presence Intelligence ran (mode, flash-challenge outcome,
//    face-continuity glitches) — audit context next to the liveness video.
// ---------------------------------------------------------------------------

export interface CameraIntegrity {
  suspect: boolean;
  signals: string[];
  /**
   * The camera USED: the readable name (lib/camera-name.ts) of the camera the
   * face check's feed came from, read off its MediaStreamTrack.label when the
   * stream opened; the last camera opened when there was no face check; the
   * virtual camera itself once one was seen. Never a person's name or an id.
   */
  label?: string;
  /**
   * The camera EXPECTED: the device's own physical camera, which a genuine
   * capture would come from. The first camera this session opened that is not
   * a known virtual camera; when every camera opened so far was virtual, the
   * first camera in the browser's list that is not. Absent when none is known.
   */
  expected?: string;
}

export interface LivenessSignals {
  mode: 'gestures' | 'flash' | 'both' | 'passive';
  /** The prompts this run used, in order (e.g. ['turn', 'blink']). */
  challenges?: string[];
  /** When each gesture prompt appeared and passed (liveness/prompt-timeline.ts). */
  promptTimes?: PromptTime[];
  /** The head-direction plan Core picked for this attempt (liveness/direction-plan.ts). Absent when the SDK picked its own. */
  directionPlanId?: string;
  flash?: {
    passed: boolean;
    score: number;
    matched: number;
    total: number;
    inconclusive: boolean;
    sequence: string[];
    /** When each colour came on, ms from the start of the recording. */
    onsets?: number[];
  };
  /** Face-continuity glitches observed during gesture challenges. */
  faceGlitches?: number;
  /** Whether the liveness recording reached the server, and why not when it did not. */
  video?: LivenessVideoReport;
}

/**
 * Why the liveness recording is missing. A stable, add-only vocabulary shared
 * with the React Native and Flutter SDKs; the server stores it verbatim on
 * `Verification.livenessCapture.failure`.
 */
export type LivenessVideoFailure =
  | 'recorder_unsupported' // this browser cannot record video at all
  | 'recorder_start_failed' // recording was possible but did not start
  | 'recording_empty' // the recorder stopped without producing any footage
  | 'upload_failed' // footage existed but could not be uploaded
  | 'recording_missing'; // liveness ran and no footage exists, cause unknown

export interface LivenessVideoReport {
  recorded: boolean;
  failure?: LivenessVideoFailure;
}

// Known virtual-camera / feed-injection software names (label substrings).
const VIRTUAL_CAMERA_MARKERS = [
  'obs',
  'virtual',
  'manycam',
  'xsplit',
  'snap camera',
  'droidcam',
  'iriun',
  'epoccam',
  'mmhmm',
  'splitcam',
  'youcam',
  'fake',
];

/** What one opened camera stream looked like. */
type CameraRecord = Omit<CameraIntegrity, 'expected'>;

// The face camera's record, the last camera's, and the first virtual one's,
// which outranks both for the rest of the session.
let faceCamera: CameraRecord | null = null;
let lastCamera: CameraRecord | null = null;
let suspectCamera: CameraRecord | null = null;
let expectedCamera: string | null = null;
let livenessSignals: LivenessSignals | null = null;
// Why the step could not record, when it could not. Held apart from the claim
// so it survives the step's own mode write, and settled at submit.
let recorderFailure: LivenessVideoFailure | null = null;

/** PURE. The virtual-camera software a raw label names, or null. */
export function virtualCameraMarker(rawLabel: string | null | undefined): string | null {
  const label = (rawLabel || '').toLowerCase();
  return VIRTUAL_CAMERA_MARKERS.find((marker) => label.includes(marker)) ?? null;
}

/**
 * PURE. The camera reported to the server: a virtual camera once one was seen
 * (sticky: a clean camera opened after it never hides it), else the face
 * check's camera, else the last camera opened.
 */
export function reportedCamera(records: {
  suspect: CameraRecord | null;
  face: CameraRecord | null;
  last: CameraRecord | null;
}): CameraRecord | null {
  return records.suspect ?? records.face ?? records.last;
}

/**
 * PURE. The expected camera from raw labels: the first camera opened that is
 * not virtual, else the first listed camera that is not. Null when none.
 */
export function expectedCameraFrom(openedLabels: readonly string[], listedLabels: readonly string[] = []): string | null {
  for (const raw of [...openedLabels, ...listedLabels]) {
    if (virtualCameraMarker(raw)) continue;
    const name = browserCameraName(raw);
    if (name) return name;
  }
  return null;
}

/** Looks for the device's own camera in the browser's list, when every camera opened so far was virtual. Never throws. */
function lookForExpectedCamera(): void {
  try {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        if (expectedCamera) return;
        const listed = devices.filter((d) => d.kind === 'videoinput').map((d) => d.label);
        expectedCamera = expectedCameraFrom([], listed);
      })
      .catch(() => undefined);
  } catch {
    /* best effort */
  }
}

/**
 * Inspect a just-started camera stream for injection heuristics, and note
 * which camera it is for its role (lib/capture-cameras.ts). Never throws.
 */
export function inspectCameraStream(stream: MediaStream, role: CameraRole = 'face'): void {
  try {
    const track = stream.getVideoTracks()[0];
    if (!track) return;
    noteCameraOpened(role, track.label);
    noteCameraSettings(role, track);
    const signals: string[] = [];
    const marker = virtualCameraMarker(track.label);
    if (marker) signals.push(`virtual_camera_label:${marker}`);
    if (!track.label) signals.push('empty_device_label');

    // Real hardware exposes rich capabilities; virtual devices are often bare.
    const getCapabilities = (track as MediaStreamTrack & { getCapabilities?: () => Record<string, unknown> })
      .getCapabilities;
    if (typeof getCapabilities !== 'function') {
      signals.push('no_capabilities_api');
    } else {
      const caps = getCapabilities.call(track) ?? {};
      const keys = Object.keys(caps);
      if (keys.length === 0) signals.push('empty_capabilities');
      if (!('deviceId' in caps) && keys.length > 0) signals.push('no_capability_device_id');
    }

    const settings = track.getSettings?.() ?? {};
    if (settings.frameRate !== undefined && (settings.frameRate <= 0 || settings.frameRate > 240)) {
      signals.push('implausible_frame_rate');
    }

    // Suspect only on the strong marker — the heuristics alone flag too many
    // legitimate webcams; they still ride along as context for reviewers.
    // The marker is read off the raw label; only the normalised name is kept.
    const record: CameraRecord = { suspect: marker !== null, signals, label: browserCameraName(track.label) ?? undefined };
    lastCamera = record;
    if (role === 'face') faceCamera = record;
    if (record.suspect && !suspectCamera) suspectCamera = record;
    if (!expectedCamera) {
      expectedCamera = expectedCameraFrom([track.label]);
      if (!expectedCamera) lookForExpectedCamera();
    }
  } catch {
    /* best-effort — never break camera startup */
  }
}

/** The camera block sent at submit, or null when no camera opened. */
function cameraIntegrity(): CameraIntegrity | null {
  const reported = reportedCamera({ suspect: suspectCamera, face: faceCamera, last: lastCamera });
  if (!reported) return null;
  const { label, ...rest } = reported;
  return { ...rest, ...(label ? { label } : {}), ...(expectedCamera ? { expected: expectedCamera } : {}) };
}

export function recordLivenessSignals(update: Partial<LivenessSignals> & { mode: LivenessSignals['mode'] }): void {
  livenessSignals = { ...livenessSignals, ...update };
}

/** When each gesture prompt appeared and passed (liveness/prompt-timeline.ts). */
export function recordPromptTimes(promptTimes: PromptTime[] | undefined): void {
  if (livenessSignals) livenessSignals = { ...livenessSignals, promptTimes };
}

/** The liveness step could not record (or recorded nothing). Cleared on a fresh recording. */
export function recordRecorderFailure(failure: LivenessVideoFailure | null): void {
  recorderFailure = failure;
}

/**
 * Settle the recording's state at submit, once the upload has been attempted.
 * Only when liveness actually ran (a claim exists): a flow with no liveness
 * step reports nothing.
 */
export function settleLivenessVideo(input: { hadRecording: boolean; uploaded: boolean }): void {
  if (!livenessSignals) return;
  const video: LivenessVideoReport = input.uploaded
    ? { recorded: true }
    : { recorded: false, failure: input.hadRecording ? 'upload_failed' : (recorderFailure ?? 'recording_missing') };
  livenessSignals = { ...livenessSignals, video };
}

/** Snapshot attached to the submit's device metadata (undefined when nothing collected). */
export function getIntegrityMetadata():
  | { camera?: CameraIntegrity; liveness?: LivenessSignals }
  | undefined {
  const camera = cameraIntegrity();
  if (!camera && !livenessSignals) return undefined;
  return {
    ...(camera ? { camera } : {}),
    ...(livenessSignals ? { liveness: livenessSignals } : {}),
  };
}

/** Reset between sessions (modal close). */
export function resetIntegritySignals(): void {
  faceCamera = null;
  lastCamera = null;
  suspectCamera = null;
  expectedCamera = null;
  resetCaptureCameras();
  resetCameraSettings();
  livenessSignals = null;
  recorderFailure = null;
}
