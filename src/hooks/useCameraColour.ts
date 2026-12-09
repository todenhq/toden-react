'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CAMERA_COLOUR,
  INITIAL_COLOUR_STATE,
  colourHoldsStart,
  colourTripped,
  measureRgba,
  nextColourState,
  readColour,
  type ColourState,
} from '../lib/camera-colour';
import { markColourlessCamera } from '../lib/camera-switch';
import { cameraColourCheckOn } from '../lib/camera-colour-switch';
import { useOptionalVerificationConfig } from '../context/VerificationConfigContext';
import { skinRect } from '../lib/light-level';
import { recordJourneyEvent } from '../lib/step-log';
import type { TrackedFace } from './useLightLevel';

const SAMPLE_W = 64;
const SAMPLE_H = 48;
// A face box older than this is not where the face is any more.
const FACE_BOX_MAX_AGE_MS = 1000;

/** What the step does with the feed: go on, wait a moment, or refuse it. */
export type ColourGate = 'ok' | 'hold' | 'no_colour';

/** PURE. The gate a colour state puts on the liveness or the document capture. */
export function colourGateOf(state: ColourState): ColourGate {
  if (state.verdict === 'no_colour') return 'no_colour';
  return colourHoldsStart(state) ? 'hold' : 'ok';
}

/**
 * PURE. Whether the hook reads the feed at all: the step wants it (`enabled`)
 * and the platform has not switched the check off for the organisation
 * (`served`, ServerSdkConfig.cameraColourCheck; lib/camera-colour-switch.ts).
 */
export function colourCheckActive(enabled: boolean, served: unknown): boolean {
  return enabled && cameraColourCheckOn(served);
}

/** The browser's id of the camera behind a video element, when it says. */
function cameraIdOf(video: HTMLVideoElement): string | undefined {
  const stream = video.srcObject as MediaStream | null;
  return stream?.getVideoTracks?.()[0]?.getSettings?.().deviceId;
}

/**
 * Reads the feed's colour four times a second (lib/camera-colour.ts), on the
 * face's skin when the tracker has a face and on the frame otherwise. Starts
 * again on a new stream (a switched camera). When the feed is found to have
 * no colour it says so on the journey (`camera_no_colour`) and remembers the
 * camera, so the next step does not open it again (lib/camera-switch.ts).
 *
 * Switched off by the platform (`cameraColourCheck: false` served for the
 * organisation), it reads nothing and the gate is always `'ok'`: nothing held,
 * no sentence, no journey event, no camera remembered.
 */
export function useCameraColour(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  enabled: boolean,
  stream: MediaStream | null,
  faceRef?: React.RefObject<TrackedFace | null>,
): { gate: ColourGate; state: ColourState } {
  const [state, setState] = useState<ColourState>(INITIAL_COLOUR_STATE);
  const stateRef = useRef(state);
  const active = colourCheckActive(enabled, useOptionalVerificationConfig()?.serverConfig.cameraColourCheck);

  useEffect(() => {
    stateRef.current = INITIAL_COLOUR_STATE;
    setState(INITIAL_COLOUR_STATE);
    if (!active || !stream) return;

    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const id = setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < video.HAVE_CURRENT_DATA || video.paused) return;
      let reading;
      try {
        ctx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
        const { data } = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H);
        const tracked = faceRef?.current;
        const face = tracked && Date.now() - tracked.at <= FACE_BOX_MAX_AGE_MS ? tracked.box : null;
        const rect = face ? skinRect(face, SAMPLE_W, SAMPLE_H) : null;
        // A face too small to give enough lit pixels is judged with the frame.
        let m = measureRgba(data, SAMPLE_W, SAMPLE_H, rect);
        if (rect && m.luma < 0) m = measureRgba(data, SAMPLE_W, SAMPLE_H);
        reading = readColour(m.luma, m.chroma);
      } catch {
        return; // A frame that cannot be read says nothing, and never refuses the feed.
      }
      const before = stateRef.current;
      const after = nextColourState(before, reading);
      if (after === before) return;
      stateRef.current = after;
      setState(after);
      if (colourTripped(before, after)) {
        recordJourneyEvent('camera_no_colour');
        markColourlessCamera(cameraIdOf(video));
      }
    }, CAMERA_COLOUR.sampleIntervalMs);

    return () => clearInterval(id);
  }, [active, stream, videoRef, faceRef]);

  return { gate: active ? colourGateOf(state) : 'ok', state };
}
