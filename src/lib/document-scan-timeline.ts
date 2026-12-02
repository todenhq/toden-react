// The hold line in the document intro's picture (steps/DocumentScanPreview.tsx):
// the camera's own line, drawn round the document as each side is read, held
// closed while its tick shows, then gone until the next read (2026-12-02, as
// the React Native SDK's lib/documentScanTimeline.ts traceBeats). Pure: a
// function of the loop's own clock, in seconds.

/** How the loop runs, in seconds: the picture's own numbers. */
export const SCAN_S = 1.6;
export const PASS_S = 0.8;
export const REST_S = 0.25;
export const FLIP_S = 0.75;
/** One side of a two-sided document: read it, the tick, a beat, turn it over. */
export const SIDE_S = SCAN_S + PASS_S + REST_S + FLIP_S;
/** How long the line takes to fade in at the start of a read. */
const FADE_IN_S = 0.18;
/** How long it takes to fade once the tick has gone, at most. */
const FADE_OUT_S = 0.2;

/** Seconds one loop takes. */
export function scanLoopSeconds(twoSided: boolean): number {
  return twoSided ? SIDE_S * 2 : SCAN_S + PASS_S + REST_S * 3;
}

/** The hold line's beats, per side, in seconds: plain eased timings. */
export function traceBeats(twoSided: boolean): { sides: number; fadeIn: number; draw: number; hold: number; gap: number } {
  const side = twoSided ? SIDE_S : scanLoopSeconds(false);
  return { sides: twoSided ? 2 : 1, fadeIn: FADE_IN_S, draw: SCAN_S, hold: PASS_S, gap: side - SCAN_S - PASS_S };
}

const easeOutQuad = (t: number) => 1 - (1 - t) * (1 - t);
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/**
 * PURE. The hold line `at` seconds into the loop: how far round the document
 * it is (0 to 1) and how much of it shows.
 */
export function holdLine(twoSided: boolean, at: number): { trace: number; opacity: number } {
  const beats = traceBeats(twoSided);
  const side = beats.draw + beats.hold + beats.gap;
  const t = ((at % side) + side) % side;
  if (t < beats.draw) {
    return { trace: easeInOutCubic(clamp01(t / beats.draw)), opacity: easeOutQuad(clamp01(t / beats.fadeIn)) };
  }
  if (t < beats.draw + beats.hold) return { trace: 1, opacity: 1 };
  const fade = Math.min(FADE_OUT_S, beats.gap);
  const out = t - beats.draw - beats.hold;
  if (out < fade) return { trace: 1, opacity: 1 - out / fade };
  return { trace: 0, opacity: 0 };
}
