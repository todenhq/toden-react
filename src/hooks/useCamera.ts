'use client';

import { recordJourneyEvent } from '../lib/step-log';
import { useRef, useState, useEffect, useCallback } from 'react';
import { CAPTURE_WIDTH, CAPTURE_HEIGHT, type VideoCaptureConstraints } from '../lib/capture-settings';
import { inspectCameraStream } from '../lib/integrity-signals';
import { acquireCamera, openByDeviceId, type FacingMode } from './camera-acquire';
import { colourlessCameras, pickOtherCamera } from '../lib/camera-switch';
import {
  cameraOptions,
  forgetChosenCamera,
  readChosenCamera,
  rememberedCameraToOpen,
  writeChosenCamera,
  type CameraOption,
} from '../lib/camera-choice';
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
  /**
   * Open the camera the person chose earlier in this session first, and
   * remember each pick from {@link UseCameraReturn.chooseCamera}
   * (lib/camera-choice.ts). The document camera's; the selfie never sets it.
   */
  rememberChoice?: boolean;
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
  /**
   * Every camera attached, by the browser's names. Listed once the camera is
   * open (names are empty before it is allowed) and again when one is
   * plugged in or out.
   */
  cameras: CameraOption[];
  /** The device id of the camera in use, once it is open. */
  currentCameraId: string | null;
  /** Reopens the preview on this camera, at the same resolution. */
  chooseCamera: (deviceId: string) => void;
}

function stopAllTracks(stream: MediaStream | null) {
  if (!stream) return;
  stream.getTracks().forEach((track) => track.stop());
}

export function useCamera({
  facingMode = 'user',
  enabled = true,
  resolution = { width: CAPTURE_WIDTH, height: CAPTURE_HEIGHT },
  rememberChoice = false,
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
  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [currentCameraId, setCurrentCameraId] = useState<string | null>(null);
  const rememberChoiceRef = useRef(rememberChoice);
  rememberChoiceRef.current = rememberChoice;
  // The unnamed camera's fallback name, read when the list is built.
  const fallbackNameRef = useRef((n: number) => t('general.camera.numbered', { n }));
  fallbackNameRef.current = (n: number) => t('general.camera.numbered', { n });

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

  // The cameras attached, by name, and whether there is another to move to.
  // Ids and names are listed only once a camera is allowed, so this runs after
  // the stream opens.
  const listCameras = useCallback(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        const options = cameraOptions(devices, fallbackNameRef.current);
        setCameras(options);
        setCanSwitch(options.length > 1);
      })
      .catch(() => undefined);
  }, []);

  const startCamera = useCallback(async (mode: FacingMode, signal?: AbortSignal, deviceId?: string) => {
    setError(null);
    setPermissionDenied(false);
    setIsReady(false);

    // Stop any existing stream first
    stopAllTracks(streamRef.current);

    try {
      const remembered = deviceId || !rememberChoiceRef.current ? null : await rememberedCamera();
      const mediaStream = deviceId
        ? await openByDeviceId(deviceId, resolutionRef.current)
        : ((remembered ? await openRememberedCamera(remembered, resolutionRef.current) : null) ??
          (await acquireCamera(mode, resolutionRef.current, { avoidColourless: colourCheckOnRef.current })));

      // If the effect was cleaned up while we awaited, stop the new stream immediately
      if (signal?.aborted) {
        mediaStream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = mediaStream;
      setStream(mediaStream);
      // Injection heuristics (virtual cameras, bare emulated devices) — rides
      // the submit's device metadata — and the camera's name for the uploads
      // it takes: the face check's camera faces the person, any other is the
      // document camera (lib/capture-cameras.ts). Best-effort, never blocks startup.
      inspectCameraStream(mediaStream, mode === 'user' ? 'face' : 'document');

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
          setCurrentCameraId(mediaStream.getVideoTracks()[0]?.getSettings().deviceId ?? null);
          listCameras();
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
  }, [listCameras]);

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

  const chooseCamera = useCallback(
    (deviceId: string) => {
      if (rememberChoiceRef.current) writeChosenCamera(deviceId);
      if (deviceId === streamRef.current?.getVideoTracks()[0]?.getSettings().deviceId) return;
      void startCamera(facingMode, undefined, deviceId);
    },
    [startCamera, facingMode],
  );

  // A camera plugged in or out while the preview runs (a phone used as a
  // webcam can join late) updates the list.
  useEffect(() => {
    const media = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
    if (!enabled || !isReady || !media?.addEventListener) return undefined;
    media.addEventListener('devicechange', listCameras);
    return () => media.removeEventListener('devicechange', listCameras);
  }, [enabled, isReady, listCameras]);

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
  return {
    videoRef,
    stream,
    isReady,
    error: shownError,
    permissionDenied,
    restart,
    stop,
    canSwitch,
    switchCamera,
    cameras,
    currentCameraId,
    chooseCamera,
  };
}

/** The camera chosen earlier this session, unless it is known to be gone. */
async function rememberedCamera(): Promise<string | null> {
  const remembered = readChosenCamera();
  if (!remembered) return null;
  try {
    return rememberedCameraToOpen(remembered, (await navigator.mediaDevices?.enumerateDevices?.()) ?? []);
  } catch {
    return remembered;
  }
}

/**
 * Opens the remembered camera, or null when it cannot be opened (unplugged,
 * busy) so the usual pick takes over and the stale choice is forgotten. A
 * refused permission is thrown, so it is reported as itself.
 */
async function openRememberedCamera(
  deviceId: string,
  resolution: VideoCaptureConstraints,
): Promise<MediaStream | null> {
  try {
    return await openByDeviceId(deviceId, resolution);
  } catch (err) {
    const name = (err as { name?: unknown } | null)?.name;
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') throw err;
    forgetChosenCamera();
    return null;
  }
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
