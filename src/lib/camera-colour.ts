// Is the camera showing colour? A feed with none is refused before the
// liveness starts and before a document is captured.
//
// Why (2026-12-09): a whole liveness recording came in black and white. It was
// an infrared camera (a computer's face-unlock camera, or night vision in a
// dark room): the skin glows evenly and there is no colour anywhere. Nothing
// checked colour, so it passed, and the checks after it that need colour (the
// screen-flash reflections, the face match against a colour ID) could not
// work. On that feed the mean chroma stayed under 0.8 on every frame, where a
// colour face reads in the tens.
//
// The measure is chroma, the distance of a pixel's colour from grey:
// hypot(Cb - 128, Cr - 128) with ITU-R BT.601 Cb and Cr on the 0..255 scale.
// Grey (R = G = B) is 0. It is taken as the mean over the pixels of the face's
// skin when a face is tracked, else over the frame; a mobile SDK that only has
// the mean colour of the face takes the chroma of that colour, which is never
// more than the mean chroma, so the same floor is safe for both.
//
// One reading never decides: CONFIRM_READINGS colourless readings in a row
// (about a second) say there is no colour, while one colour reading says there
// is. Pixels too dark or too washed out to show colour are not counted, and a
// region with too few left is not judged at all (the lighting notice speaks to
// it). The measure and the line are Core's (the selfie capture check and the
// liveness review), so the SDK refuses what Core would. Mirrored by React Native
// (liveness/cameraColour.ts) and Flutter (liveness/camera_colour.dart), all
// three tested against the same camera-colour.vectors.json: change a rule here
// and in both.
//
// PURE: no DOM. useCameraColour feeds it pixels.

/** The rules, pinned by camera-colour.vectors.json in every SDK. */
export const CAMERA_COLOUR = {
  /**
   * Mean chroma below this is no colour. The same line as Core's selfie and
   * recording checks: the infrared feed read 0.3 to 0.8, colour faces 11 and up
   * (28 to 41 measured on the face box, 9 to 16 with the light cut to a third).
   */
  chromaFloor: 3,
  /** A pixel darker than this is not counted: a colour camera loses its colour in the dark too. */
  lumaMin: 40,
  /** A pixel brighter than this is not counted: a washed-out picture is white whatever the camera. */
  lumaMax: 240,
  /** A region with fewer counted pixels than this share of its own is too dark (or bright) to judge. */
  minLitShare: 0.2,
  /** Nor one with fewer counted pixels than this. */
  minLitSamples: 64,
  /** Colourless readings in a row before the feed is said to have no colour. */
  confirmReadings: 4,
  /** Colour readings in a row before a feed said to have none is believed again. */
  recoverReadings: 2,
  /** How often the feed is read, so CONFIRM_READINGS is about one second. */
  sampleIntervalMs: 250,
} as const;

/** What one reading says. */
export type ColourReading = 'colour' | 'colourless' | 'unjudged';

/** What the readings so far say: not decided yet, colour, or no colour. */
export type ColourVerdict = 'pending' | 'colour' | 'no_colour';

export interface ColourState {
  verdict: ColourVerdict;
  /** Colourless readings in a row. */
  colourless: number;
  /** Colour readings in a row. */
  coloured: number;
}

export const INITIAL_COLOUR_STATE: ColourState = { verdict: 'pending', colourless: 0, coloured: 0 };

/** ITU-R BT.601 luma of one colour, 0..255. */
export function lumaOf(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** Chroma of one colour: its distance from grey on the BT.601 Cb/Cr plane, 0..~180. */
export function chromaOf(r: number, g: number, b: number): number {
  const cb = -0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 0.5 * r - 0.418688 * g - 0.081312 * b;
  return Math.hypot(cb, cr);
}

/** One reading from a mean luma and a chroma. Anything not a real measurement is not judged. */
export function readColour(luma: number, chroma: number): ColourReading {
  if (!Number.isFinite(luma) || !Number.isFinite(chroma) || luma < 0 || chroma < 0) return 'unjudged';
  if (luma < CAMERA_COLOUR.lumaMin || luma > CAMERA_COLOUR.lumaMax) return 'unjudged';
  return chroma < CAMERA_COLOUR.chromaFloor ? 'colourless' : 'colour';
}

/** One reading from a single mean colour (a mobile detector's face patch). */
export function readColourOfRgb(rgb: readonly [number, number, number] | null | undefined): ColourReading {
  if (!rgb || rgb.some((c) => !Number.isFinite(c) || c < 0)) return 'unjudged';
  return readColour(lumaOf(rgb[0], rgb[1], rgb[2]), chromaOf(rgb[0], rgb[1], rgb[2]));
}

/** A rectangle of pixels, end exclusive. */
export interface PixelRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Whether a pixel of this luma is counted: neither too dark nor washed out to show colour. */
export function isLitLuma(luma: number): boolean {
  return luma >= CAMERA_COLOUR.lumaMin && luma <= CAMERA_COLOUR.lumaMax;
}

/** Whether enough of a region's samples were counted to judge it. */
export function enoughLit(lit: number, total: number): boolean {
  return lit >= CAMERA_COLOUR.minLitSamples && lit >= total * CAMERA_COLOUR.minLitShare;
}

/**
 * Mean luma and mean per-pixel chroma of an RGBA buffer, over a rectangle or
 * the whole frame, counting only the pixels lit enough to show colour. A
 * region with too few of them reads as -1, which is never judged.
 */
export function measureRgba(
  data: ArrayLike<number>,
  frameW: number,
  frameH: number,
  rect?: PixelRect | null,
): { luma: number; chroma: number } {
  const r = rect ?? { x0: 0, y0: 0, x1: frameW, y1: frameH };
  let luma = 0;
  let chroma = 0;
  let lit = 0;
  let total = 0;
  for (let y = r.y0; y < r.y1; y++) {
    for (let x = r.x0; x < r.x1; x++) {
      const i = (y * frameW + x) * 4;
      total++;
      const l = lumaOf(data[i], data[i + 1], data[i + 2]);
      if (!isLitLuma(l)) continue;
      luma += l;
      chroma += chromaOf(data[i], data[i + 1], data[i + 2]);
      lit++;
    }
  }
  return enoughLit(lit, total) ? { luma: luma / lit, chroma: chroma / lit } : { luma: -1, chroma: -1 };
}

/** The state after one more reading. */
export function nextColourState(state: ColourState, reading: ColourReading): ColourState {
  if (reading === 'unjudged') return state;
  if (reading === 'colour') {
    const coloured = state.coloured + 1;
    const stillNone = state.verdict === 'no_colour' && coloured < CAMERA_COLOUR.recoverReadings;
    return { verdict: stillNone ? 'no_colour' : 'colour', colourless: 0, coloured };
  }
  const colourless = state.colourless + 1;
  const verdict = colourless >= CAMERA_COLOUR.confirmReadings ? 'no_colour' : state.verdict;
  return { verdict, colourless, coloured: 0 };
}

/**
 * Whether the liveness (or a document capture) must wait. It waits while the
 * feed has no colour, and while a first colourless reading has not yet been
 * answered either way, so the liveness can never start in the second it
 * takes to decide. A colour feed's stray grey frame does not hold it.
 */
export function colourHoldsStart(state: ColourState): boolean {
  return state.verdict === 'no_colour' || (state.verdict === 'pending' && state.colourless > 0);
}

/** Whether this reading turned the verdict to no colour: the moment to tell the journey. */
export function colourTripped(before: ColourState, after: ColourState): boolean {
  return before.verdict !== 'no_colour' && after.verdict === 'no_colour';
}
