// The selfie gate, judged on the frame that becomes the selfie. Pure.
//
// User report 2026-12-12: a selfie came out with the face cut off at the
// left edge, half out of the picture, mostly shoulder and wall. The person
// had held still in the circle for the shutter, then moved away as it fired.
// The still is the best frame of the run (selfie-candidates.ts), and frames
// were scored on pose, eyes and sharpness only, never on where the face sat,
// so a frame of the face leaving, scored as it went, could be the one kept.
//
// So a frame may become the selfie only if it passes the gate itself: centred
// and at the right distance as the positioning check judges a face held still
// (checkFacePosition, never its looser "moving" form), and every point of the
// face inside the camera frame. The face mesh places points past the edge of
// a face that is partly out of the picture, so the mesh's own extent says
// when part of the face is missing from the still.

import { checkFacePosition, type FacePositionFrame } from '../liveness/gesture-detector/position';
import type { NormalizedLandmark } from '../liveness/types';

/** How near the frame's edge (a share of it) the face may come. */
export const FACE_EDGE_MARGIN = 0.02;

/**
 * Whether a frame may be the selfie: `ok`, or why not. `position` is a face
 * off-centre or at the wrong distance; `outside` is part of the face past the
 * frame's edge.
 */
export type SelfieGate = 'ok' | 'position' | 'outside';

/** PURE. Every point of the face mesh at least `margin` inside the frame. */
export function faceInsideFrame(landmarks: readonly NormalizedLandmark[], margin = FACE_EDGE_MARGIN): boolean {
  if (landmarks.length === 0) return false;
  for (const p of landmarks) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
    if (p.x < margin || p.x > 1 - margin || p.y < margin || p.y > 1 - margin) return false;
  }
  return true;
}

/**
 * PURE. The gate for one frame. `window` is the face window when the step has
 * one (lib/liveness-cutout), judged as a face held still.
 */
export function selfieGate(landmarks: NormalizedLandmark[], window?: FacePositionFrame['window'] | null): SelfieGate {
  const pos = checkFacePosition(landmarks, undefined, window ? { window } : undefined);
  if (!pos.isCentered || !pos.isCorrectDistance) return 'position';
  return faceInsideFrame(landmarks) ? 'ok' : 'outside';
}
