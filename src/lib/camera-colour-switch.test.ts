import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cameraColourCheckOn, servedCameraColourCheck } from './camera-colour-switch';
import { mergeWorkflowConfig } from './workflow-merge';
import { MAX_FORCED_SELFIE_RETAKES, selfieRetakeAdvice } from './selfie-capture-check';
import { markColourlessCamera, resetColourlessCameras } from './camera-switch';
import { colourCheckActive } from '../hooks/useCameraColour';
import { acquireCamera } from '../hooks/camera-acquire';
import type { WorkflowConfigPayload } from '../services/api';

const read = (p: string) => readFileSync(new URL(p, import.meta.url).pathname, 'utf8');

describe('the served switch', () => {
  it('is off when any served source says false, and on when absent or true', () => {
    expect(servedCameraColourCheck(false)).toBe(false);
    expect(servedCameraColourCheck(undefined, false)).toBe(false);
    expect(servedCameraColourCheck(true, false)).toBe(false);
    expect(servedCameraColourCheck(undefined)).toBeUndefined();
    expect(servedCameraColourCheck(true)).toBeUndefined();
    expect(servedCameraColourCheck()).toBeUndefined();
    expect(cameraColourCheckOn(false)).toBe(false);
    expect(cameraColourCheckOn(undefined)).toBe(true);
    expect(cameraColourCheckOn(true)).toBe(true);
  });
});

describe('the colour hook with the switch', () => {
  it('reads nothing when the platform switched the check off', () => {
    expect(colourCheckActive(true, false)).toBe(false);
  });

  it('runs as before when the switch is absent or true', () => {
    expect(colourCheckActive(true, undefined)).toBe(true);
    expect(colourCheckActive(true, true)).toBe(true);
    expect(colourCheckActive(false, undefined)).toBe(false);
  });

  it('holds nothing, says nothing and tells the journey nothing when off', () => {
    const hook = read('../hooks/useCameraColour.ts');
    // The interval that reads frames, trips the gate and records the journey
    // event runs only while active; the gate is 'ok' otherwise.
    expect(hook).toContain('colourCheckActive(enabled, useOptionalVerificationConfig()?.serverConfig.cameraColourCheck)');
    expect(hook).toContain('if (!active || !stream) return;');
    expect(hook).toContain("return { gate: active ? colourGateOf(state) : 'ok', state };");
  });
});

describe('the served value reaches the mount, and only from the server', () => {
  it('never carries an integrator prop of that name through the workflow merge', () => {
    const props = { cameraColourCheck: false, country: 'NG' } as Record<string, unknown>;
    expect(mergeWorkflowConfig({} as WorkflowConfigPayload, props)).not.toHaveProperty('cameraColourCheck');
    const flow = { cameraColourCheck: false } as WorkflowConfigPayload;
    expect(mergeWorkflowConfig(flow, { cameraColourCheck: true } as Record<string, unknown>)).not.toHaveProperty(
      'cameraColourCheck',
    );
  });

  it('reads the workflow config, the hosted snapshot, /config and the session start', () => {
    const verification = read('../Verification.tsx');
    expect(verification).toContain('cameraColourCheck: servedCameraColourCheck(state.flow.config.cameraColourCheck),');
    expect(verification).toContain(
      'setSessionColourCheck(servedCameraColourCheck(started.configSnapshot?.cameraColourCheck));',
    );
    expect(verification).toContain('sessionCameraColourCheck={sessionColourCheck}');
    expect(read('../hosted/HostedFlow.tsx')).toContain('cameraColourCheck: servedCameraColourCheck(snap.cameraColourCheck),');
    const context = read('../context/VerificationConfigContext.tsx');
    expect(context).toContain('cameraColourCheck: servedCameraColourCheck(res.cameraColourCheck),');
    expect(context).toContain(
      'cameraColourCheck: servedCameraColourCheck(serverConfig.cameraColourCheck, sessionCameraColourCheck),',
    );
  });

  it('is not an integrator option', () => {
    expect(read('../types/config.ts')).not.toContain('cameraColourCheck');
  });
});

describe('the selfie capture check with the switch', () => {
  const colourless = { face: true, usable: false, problem: 'dark' as const, colour: false, reason: 'no_colour' };

  it('asks for no retake on no_colour when the check is off', () => {
    expect(selfieRetakeAdvice(colourless, 0, { colourCheck: false })).toBeNull();
    expect(selfieRetakeAdvice({ face: false, usable: false, problem: 'no_face' }, 0, { colourCheck: false })).toEqual({
      problem: 'no_face',
      canContinue: false,
    });
  });

  it('asks as before when the check is on', () => {
    expect(selfieRetakeAdvice(colourless, 0, { colourCheck: true })).toEqual({ problem: 'no_colour', canContinue: false });
    expect(selfieRetakeAdvice(colourless, MAX_FORCED_SELFIE_RETAKES)).toEqual({ problem: 'no_colour', canContinue: true });
  });

  it('is told by the liveness step', () => {
    expect(read('../steps/LivenessStep.tsx')).toContain(
      'colourCheck: cameraColourCheckOn(config.serverConfig.cameraColourCheck),',
    );
  });
});

describe('opening a camera remembered without colour', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetColourlessCameras();
  });

  function fakeStream(deviceId: string) {
    const stop = vi.fn();
    return {
      deviceId,
      stop,
      getTracks: () => [{ stop }],
      getVideoTracks: () => [{ getSettings: () => ({ deviceId }) }],
    } as unknown as MediaStream & { deviceId: string; stop: () => void };
  }

  function stubCameras() {
    const getUserMedia = vi.fn(async (constraints: { video: { deviceId?: { exact: string } } }) =>
      fakeStream(constraints.video.deviceId?.exact ?? 'infrared'),
    );
    const enumerateDevices = vi.fn(async () => [
      { kind: 'videoinput', deviceId: 'infrared' },
      { kind: 'videoinput', deviceId: 'colour' },
    ]);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia, enumerateDevices } });
    return { getUserMedia };
  }

  const resolution = { width: 640, height: 480 };

  it('passes it over for another while the check is on', async () => {
    stubCameras();
    markColourlessCamera('infrared');
    const stream = (await acquireCamera('user', resolution)) as MediaStream & { deviceId: string };
    expect(stream.deviceId).toBe('colour');
  });

  it('opens it like any other when the check is off', async () => {
    const { getUserMedia } = stubCameras();
    markColourlessCamera('infrared');
    const stream = (await acquireCamera('user', resolution, { avoidColourless: false })) as MediaStream & {
      deviceId: string;
    };
    expect(stream.deviceId).toBe('infrared');
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('is told by the camera hook', () => {
    const hook = read('../hooks/useCamera.ts');
    expect(hook).toContain('cameraColourCheckOn(useOptionalVerificationConfig()?.serverConfig.cameraColourCheck)');
    expect(hook).toContain('{ avoidColourless: colourCheckOnRef.current }');
  });
});
