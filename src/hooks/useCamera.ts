'use client';

import { recordJourneyEvent } from '../lib/step-log';
import { useRef, useState, useEffect, useCallback } from 'react';
import { CAPTURE_WIDTH, CAPTURE_HEIGHT, type VideoCaptureConstraints } from '../lib/capture-settings';
import { inspectCameraStream } from '../lib/integrity-signals';
import { acquireCamera, openByDeviceId, type FacingMode } from './camera-acquire';
import { colourlessCameras, pickOtherCamera, videoInputs } from '../lib/camera-switch';
import { cameraColourCheckOn } from '../lib/camera-colour-switch';
import { useOptionalVerificationConfig } from '../context/VerificationConfigContext';
import { useText } from '../i18n';

export type { FacingMode };

export interface UseCameraOptions {
  facingMode?: FacingMode;
  enabled?: boolean;
  /**
   * Target capture resolution. Defaults to the liveness/selfie resolution
   * ({@link CAPTURE_WIDTH}×{@link CAPTURE_HEIGHT}); document capture passes a
   * higher resolution so the OCR still stays sharp.
   */
  resolution?: VideoCaptureConstraints;
}

export interface UseCameraReturn {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  stream: MediaStream | null;
  isReady: boolean;
  error: string | null;
  permissionDenied: boolean;
  restart: (facingMode?: FacingMode) => void;
  stop: () => void;
  /** More than one camera is attached, so the person can move to another. */
  canSwitch: boolean;
  /**
   * Opens the next camera, one not yet found without colour where there is
   * one (lib/camera-switch.ts). Offered when the feed shows no colour.
   */
  switchCamera: () => void;
}

function stopAllTracks(stream: MediaStream | null) {
  if (!stream) return;
  stream.getTracks().forEach((track) => track.stop());
}

export function useCamera({
  facingMode = 'user',
  enabled = true,
  resolution = { width: CAPTURE_WIDTH, height: CAPTURE_HEIGHT },
}: UseCameraOptions = {}): UseCameraReturn {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isReady, setIsReady] = useState(false);
  // A catalogue key for the SDK's own messages, or the browser's raw message.
  const [error, setError] = useState<{ key: string } | { raw: string } | null>(null);
  const t = useText();
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [canSwitch, setCanSwitch] = useState(false);

  // Hold the latest resolution in a ref so `startCamera` stays stable even
  // though callers pass a fresh object literal each render (which would
  // otherwise restart the camera on every render).
  const resolutionRef = useRef(resolution);
  resolutionRef.current = resolution;
  // With the colour check switched off by the platform (lib/camera-colour-switch.ts),
  // a camera remembered as colourless is opened like any other. A ref, so
  // `startCamera` stays stable.
  const colourCheckOnRef = useRef(true);
  colourCheckOnRef.current = cameraColourCheckOn(useOptionalVerificationConfig()?.serverConfig.cameraColourCheck);

  const startCamera = useCallback(async (mode: FacingMode, signal?: AbortSignal, deviceId?: string) => {
    setError(null);
    setPermissionDenied(false);
    setIsReady(false);

    // Stop any existing stream first
    stopAllTracks(streamRef.current);

    try {
      const mediaStream = deviceId
        ? await openByDeviceId(deviceId, resolutionRef.current)
        : await acquireCamera(mode, resolutionRef.current, { avoidColourless: colourCheckOnRef.current });

      // If the effect was cleaned up while we awaited, stop the new stream immediately
      if (signal?.aborted) {
        mediaStream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = mediaStream;
      setStream(mediaStream);
      // Injection heuristics (virtual cameras, bare emulated devices) — rides
      // the submit's device metadata. Best-effort, never blocks startup.
      inspectCameraStream(mediaStream);

      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        try {
          await videoRef.current.play();
        } catch (playErr) {
          // If our abort signal fired, the component cleaned up — bail out entirely
          if (signal?.aborted) return;
          // AbortError without our signal being aborted means the browser interrupted play()
          // because autoPlay already started it (concurrent call). The stream is still live —
          // fall through so we set isReady below.
          if (!(playErr instanceof DOMException && playErr.name === 'AbortError')) {
            throw playErr;
          }
        }
        if (!signal?.aborted) {
          setIsReady(true);
          countCameras(setCanSwitch);
        }
      }
    } catch (err) {
      // Don't surface errors if the effect was already cleaned up
      if (signal?.aborted) return;

      const message = err instanceof Error ? { raw: err.message } : { key: 'general.camera.failed' };

      // On the journey too, for drop-off insights (lib/step-log.ts).
      recordCameraFailure(err);

      if (
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
      ) {
        setPermissionDenied(true);
        setError({ key: 'general.camera.permissionDenied' });
      } else if (
        err instanceof DOMException &&
        err.name === 'NotFoundError'
      ) {
        setError({ key: 'general.camera.notFound' });
      } else {
        setError(message);
      }
    }
  }, []);

  const stop = useCallback(() => {
    stopAllTracks(streamRef.current);
    streamRef.current = null;
    setStream(null);
    setIsReady(false);
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const switchCamera = useCallback(() => {
    void (async () => {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const current = streamRef.current?.getVideoTracks()[0]?.getSettings().deviceId;
      let next: string | null = null;
      try {
        next = pickOtherCamera(await navigator.mediaDevices.enumerateDevices(), current, colourlessCameras());
      } catch {
        return;
      }
      if (next) await startCamera(facingMode, undefined, next);
    })();
  }, [startCamera, facingMode]);

  const restart = useCallback(
    (mode?: FacingMode) => {
      startCamera(mode ?? facingMode);
    },
    [startCamera, facingMode],
  );

  // Start on mount / facingMode change
  useEffect(() => {
    const controller = new AbortController();
    if (enabled) {
      startCamera(facingMode, controller.signal);
    }
    return () => {
      controller.abort();
      stopAllTracks(streamRef.current);
      streamRef.current = null;
      // Clear the exposed state too — otherwise consumers keep a reference to a
      // now-dead stream (tracks ended). Re-using it (e.g. starting a
      // MediaRecorder on it) throws. The next startCamera repopulates these.
      setStream(null);
      setIsReady(false);
    };
  }, [facingMode, enabled, startCamera]);

  const shownError = error === null ? null : 'key' in error ? t(error.key) : error.raw;
  return { videoRef, stream, isReady, error: shownError, permissionDenied, restart, stop, canSwitch, switchCamera };
}

/** Says whether more than one camera is attached. Ids are listed only once a camera is allowed. */
function countCameras(set: (many: boolean) => void): void {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  navigator.mediaDevices
    .enumerateDevices()
    .then((devices) => set(videoInputs(devices).length > 1))
    .catch(() => undefined);
}

/**
 * PURE in effect: records why the camera did not start. Refused is
 * `camera_denied`; none found, in use or anything else is `camera_unavailable`.
 */
export function recordCameraFailure(err: unknown): void {
  const name = (err as { name?: unknown } | null)?.name;
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    recordJourneyEvent('camera_denied');
  } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    recordJourneyEvent('camera_unavailable', 'not_found');
  } else if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    recordJourneyEvent('camera_unavailable', 'in_use');
  } else {
    recordJourneyEvent('camera_unavailable', 'other');
  }
}
