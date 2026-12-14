import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NormalizedLandmark } from '../liveness/types';
import { SelfieCandidates } from './selfie-candidates';
import { faceInsideFrame, selfieGate } from './selfie-gate';
import { CAPTURE_STABLE_FRAMES, CAPTURE_WAIT_MS, MAX_SHUTTER_REFUSALS, SelfieShutter } from './selfie-shutter';

// A synthetic face mesh (no real face): 468 points spread over a face box
// centred at (cx, cy), `w` of the frame wide, with the points the checks read
// set where a face looking straight at the camera has them. `turn` moves the
// nose sideways, in shares of the face's width.
function mesh(cx: number, cy: number, w: number, turn = 0): NormalizedLandmark[] {
  const h = w * 1.3;
  const points = Array.from({ length: 468 }, (_, i) => ({
    x: cx - w / 2 + ((i % 20) / 19) * w,
    y: cy - h / 2 + (Math.floor(i / 20) / 23) * h,
    z: 0,
  }));
  const set = (i: number, dx: number, dy: number) => (points[i] = { x: cx + dx * w, y: cy + dy * h, z: 0 });
  set(234, -0.5, 0);
  set(454, 0.5, 0);
  // Eyes, open: [outer, upper, upper, inner, lower, lower] each side.
  set(33, -0.3, -0.1);
  set(160, -0.25, -0.13);
  set(158, -0.15, -0.13);
  set(133, -0.1, -0.1);
  set(153, -0.15, -0.07);
  set(144, -0.25, -0.07);
  set(362, 0.1, -0.1);
  set(385, 0.15, -0.13);
  set(387, 0.25, -0.13);
  set(263, 0.3, -0.1);
  set(373, 0.25, -0.07);
  set(380, 0.15, -0.07);
  // The nose 60% of the way from the eyes to the mouth: straight on.
  set(1, turn, 0.08);
  set(13, 0, 0.19);
  set(14, 0, 0.21);
  return points;
}

/** In the circle, the whole face in the picture. */
const held = (turn = 0) => mesh(0.5, 0.5, 0.4, turn);
/** Leaving: centred enough and the right size, but cut off at the left edge. */
const leaving = () => mesh(0.3, 0.5, 0.68);
/** Gone to the side: off-centre and half out of the picture. */
const aside = () => mesh(0.12, 0.5, 0.4);

describe('the selfie gate', () => {
  it('passes a face held in the circle', () => {
    expect(selfieGate(held())).toBe('ok');
    expect(faceInsideFrame(held())).toBe(true);
  });

  it('refuses a face cut off at the edge of the picture, however centred', () => {
    expect(faceInsideFrame(leaving())).toBe(false);
    expect(selfieGate(leaving())).toBe('outside');
  });

  it('refuses a face gone off-centre', () => {
    expect(selfieGate(aside())).toBe('position');
  });

  it('refuses a face too far away, judged as a face held still', () => {
    expect(selfieGate(mesh(0.5, 0.5, 0.2))).toBe('position');
  });

  it('judges against the face window when the step has one', () => {
    const window = { width: 0.6, height: 0.6 };
    expect(selfieGate(mesh(0.5, 0.5, 0.4), window)).toBe('ok');
    // Inside the picture, but its centre far out of the window.
    expect(selfieGate(mesh(0.33, 0.5, 0.4), window)).toBe('position');
  });
});

// A canvas stand-in: the candidates only draw, size and read pixels.
let made = 0;
function fakeCanvas(width = 0, height = 0) {
  const id = ++made;
  return {
    id,
    width,
    height,
    getContext: () => ({
      drawImage: () => {},
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    }),
  };
}

beforeEach(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas() });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const snap = () => fakeCanvas(640, 480) as unknown as HTMLCanvasElement;

/**
 * The capture as the liveness hook runs it: each frame is judged by the gate,
 * offered to the candidates with that verdict, and fed to the shutter; when the
 * shutter fires, the selfie is the run's best still (or none).
 */
function capture(frames: Array<{ landmarks: NormalizedLandmark[]; at?: number }>) {
  const candidates = new SelfieCandidates();
  const shutter = new SelfieShutter();
  shutter.reset(0);
  const shots: Array<HTMLCanvasElement | null> = [];
  const verdicts: string[] = [];
  frames.forEach(({ landmarks, at }, i) => {
    if (shutter.hasFired) return;
    const verdict = candidates.consider(snap(), landmarks, selfieGate(landmarks));
    verdicts.push(verdict);
    const usable = verdict === 'kept' || verdict === 'worse';
    const call = shutter.frame({ usable, hasStill: candidates.bestCanvas !== null, now: at ?? i * 33 });
    if (call === 'shoot') shots.push(candidates.bestCanvas);
  });
  return { candidates, shutter, shots, verdicts };
}

const times = (n: number, frame: () => NormalizedLandmark[]) => Array.from({ length: n }, () => ({ landmarks: frame() }));

describe('the selfie comes from a frame that passed the gate', () => {
  it('takes a face held in the circle as before', () => {
    const run = capture(times(CAPTURE_STABLE_FRAMES + 1, () => held()));
    expect(run.shots).toHaveLength(1);
    expect(run.shots[0]).not.toBeNull();
    expect(run.verdicts[0]).toBe('kept');
  });

  it('never keeps a frame of the face leaving, even one that scores better', () => {
    const candidates = new SelfieCandidates();
    // Slightly turned while held, so the straight-on frame of the face leaving
    // would score higher if it were allowed to compete.
    expect(candidates.consider(snap(), held(0.05), selfieGate(held(0.05)))).toBe('kept');
    const kept = candidates.bestCanvas;
    expect(candidates.consider(snap(), leaving(), selfieGate(leaving()))).toBe('outside');
    expect(candidates.consider(snap(), aside(), selfieGate(aside()))).toBe('outside');
    expect(candidates.bestCanvas).toBe(kept);
    // Judged without the gate, the frame of the face leaving would have won:
    // the selfie of the report.
    const ungated = new SelfieCandidates();
    ungated.consider(snap(), held(0.05), 'ok');
    expect(ungated.consider(snap(), leaving(), 'ok')).toBe('kept');
  });

  it('a failing frame at the moment of capture does not fire the shutter and asks for the circle again', () => {
    const frames = [...times(CAPTURE_STABLE_FRAMES, () => held(0.05)), { landmarks: leaving() }];
    const run = capture(frames);
    expect(run.shots).toHaveLength(0);
    expect(run.verdicts.at(-1)).toBe('outside');
    expect(run.shutter.hasFired).toBe(false);
    // Back in the circle, the shutter fires on a still the gate passed.
    const again = capture([...frames, ...times(CAPTURE_STABLE_FRAMES, () => held(0.05))]);
    expect(again.shots).toHaveLength(1);
    expect(again.shots[0]).toBe(again.candidates.bestCanvas);
    expect(again.verdicts.filter((v) => v === 'kept')).toHaveLength(1);
  });

  it('after the wait, the stand-in is the best still the gate passed, never the frame in view', () => {
    const frames = [{ landmarks: held(), at: 0 }, { landmarks: leaving(), at: CAPTURE_WAIT_MS + 1 }];
    const run = capture(frames);
    expect(run.shots).toHaveLength(1);
    expect(run.verdicts).toEqual(['kept', 'outside']);
    expect(run.shots[0]).toBe(run.candidates.bestCanvas);
  });

  it('takes nothing after it fires, so a later frame can never replace the selfie', () => {
    const run = capture([...times(CAPTURE_STABLE_FRAMES + 1, () => held()), ...times(20, () => leaving())]);
    expect(run.shots).toHaveLength(1);
    expect(run.verdicts).toHaveLength(CAPTURE_STABLE_FRAMES + 1);
    expect(run.shutter.frame({ usable: true, hasStill: true, now: 1e6 })).toBe('wait');
  });
});

describe('the shutter with no confirmed still', () => {
  it('goes back to the gate, not counted as a failure until it keeps happening', () => {
    const shutter = new SelfieShutter();
    shutter.reset(0);
    for (let i = 1; i < MAX_SHUTTER_REFUSALS; i++) {
      for (let f = 0; f <= CAPTURE_STABLE_FRAMES; f++) shutter.frame({ usable: true, hasStill: false, now: f });
      expect(shutter.hasFired).toBe(true);
      expect(shutter.refused(100)).toBe('again');
      expect(shutter.hasFired).toBe(false);
      expect(shutter.stable).toBe(0);
    }
    for (let f = 0; f <= CAPTURE_STABLE_FRAMES; f++) shutter.frame({ usable: true, hasStill: false, now: f });
    expect(shutter.refused(200)).toBe('give_up');
  });

  it('forgets earlier refusals once a selfie is taken', () => {
    const shutter = new SelfieShutter();
    shutter.reset(0);
    shutter.refused(0);
    shutter.refused(0);
    shutter.taken();
    expect(shutter.refused(0)).toBe('again');
  });
});
