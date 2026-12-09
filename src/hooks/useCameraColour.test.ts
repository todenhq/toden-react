import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INITIAL_COLOUR_STATE, nextColourState, type ColourReading } from '../lib/camera-colour';
import { colourGateOf } from './useCameraColour';

const read = (p: string) => readFileSync(new URL(p, import.meta.url).pathname, 'utf8');

/** The gate after each reading, from a fresh feed. */
function gates(readings: ColourReading[]): string[] {
  let state = INITIAL_COLOUR_STATE;
  return readings.map((reading) => {
    state = nextColourState(state, reading);
    return colourGateOf(state);
  });
}

describe('colourGateOf', () => {
  it('holds from the first grey reading and refuses after four', () => {
    expect(gates(['colourless', 'colourless', 'colourless', 'colourless'])).toEqual(['hold', 'hold', 'hold', 'no_colour']);
  });

  it('lets a colour feed go at once, and a stray grey frame does not hold it', () => {
    expect(gates(['colour', 'colourless', 'colour'])).toEqual(['ok', 'ok', 'ok']);
  });

  it('holds nothing while every frame is too dark to judge', () => {
    expect(gates(['unjudged', 'unjudged'])).toEqual(['ok', 'ok']);
  });

  it('goes on by itself once colour is back', () => {
    expect(gates(['colourless', 'colourless', 'colourless', 'colourless', 'colour', 'colour'])).toEqual([
      'hold',
      'hold',
      'hold',
      'no_colour',
      'no_colour',
      'ok',
    ]);
  });
});

describe('the colour check in the flow', () => {
  it('reads the feed on the face, starts again with a new stream, and tells the journey', () => {
    const hook = read('./useCameraColour.ts');
    expect(hook).toContain('}, [active, stream, videoRef, faceRef]);');
    expect(hook).toContain("recordJourneyEvent('camera_no_colour');");
    expect(hook).toContain('markColourlessCamera(cameraIdOf(video));');
  });

  it('keeps the liveness from starting on a feed without colour, or while it decides', () => {
    const step = read('../steps/LivenessStep.tsx');
    expect(step).toContain('useCameraColour(camera.videoRef, livenessActive, camera.stream, trackedFaceRef)');
    expect(step).toMatch(/lightLevel,\s+cameraColour,/);
    const hook = read('./useLiveness.ts');
    expect(hook).toContain("if (cameraColourRef.current === 'no_colour') {");
    expect(hook).toContain("if (cameraColourRef.current !== 'ok') {");
  });

  it('says why, and offers another camera when there is one', () => {
    const step = read('../steps/LivenessStep.tsx');
    expect(step).toContain("? t('general.camera.noColour')");
    expect(step).toContain("showsNoColour && camera.canSwitch");
    expect(read('../steps/liveness/LiveView.tsx')).toContain('onClick={p.cameraSwitch.onSwitch}');
  });

  it('takes no document photo, automatic or by the shutter, from a feed without colour', () => {
    const step = read('../steps/DocumentCaptureStep.tsx');
    expect(step).toContain('holdCapture: !recordedEnough || leaveQuestionOpen || colourHeld,');
    expect(step).toContain('const shutterBlocked = cornersBlock || colourHeld;');
    expect(step).toContain('if (colourHeldRef.current) return;');
    expect(step).toContain('if (lightLevel !== "ok" || colourHeld) {');
    expect(step).toContain('onClick={camera.switchCamera}');
  });

  it('never opens a camera already found without colour when another is attached', () => {
    expect(read('./camera-acquire.ts')).toContain(
      'const stream = avoidColourless ? await avoidColourlessCamera(opened, resolution) : opened;',
    );
  });
});
