// ─── Turning a document over ────────────────────────────────────────────────
//
// One turn for every card the SDK turns over: the sample card in the capture
// guide asking for the back (viewfinder/DocumentGhost, TurnOverPrompt), the
// review's card and the viewer switching between Front and Back (user,
// 2026-12-09: "rotate the image to the back, create that turning effect, like
// it shows when scanning the document"). Each side is a face turning about the
// vertical axis with the back of the face hidden, so the faces change over at
// a quarter turn as a real card's do. Kept pure so the angles are unit-tested.

/** The turn's length, curve and depth: the capture guide's, so the two feel the same. */
export const CARD_FLIP_MS = 800;
/**
 * Switching sides on the review's card and in the viewer: faster than the
 * capture guide's turn, which teaches the motion, because here it answers a
 * tap or a flick (user decision 2026-12-09). Same curve and depth.
 */
export const SIDE_FLIP_MS = 450;
export const CARD_FLIP_EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';
export const CARD_FLIP_PERSPECTIVE = 900;
/** Under reduced motion the sides cross-fade instead, briefly. */
export const CARD_FLIP_FADE_MS = 180;

/**
 * Where face `face` stands while face `shown` is towards the person, in
 * degrees about the vertical axis: the one shown at 0, the ones before it
 * turned away to 180, the ones after it waiting at -180. Going forward (Front
 * to Back) the shown face turns away one way; going back it comes round the
 * other way, as turning a card back over does.
 */
export function faceAngle(face: number, shown: number): number {
  if (face === shown) return 0;
  return face < shown ? 180 : -180;
}

/**
 * Whether face `face` takes part in a turn from `from` to `shown`: only the
 * face leaving and the face arriving move. Any other face jumps unseen, so it
 * never sweeps through view on its way past (a third picture in a switch).
 */
export function faceTakesPart(face: number, shown: number, from: number | null): boolean {
  return face === shown || face === from;
}

/** A face's style: the turn, or under reduced motion a cross-fade with no movement. */
export function faceStyle(
  face: number,
  shown: number,
  from: number | null,
  reduceMotion: boolean,
): {
  transform?: string;
  backfaceVisibility?: 'hidden';
  WebkitBackfaceVisibility?: 'hidden';
  opacity?: number;
  visibility?: 'hidden';
  transition: string;
} {
  if (reduceMotion) {
    return { opacity: face === shown ? 1 : 0, transition: `opacity ${CARD_FLIP_FADE_MS}ms ease` };
  }
  const moves = faceTakesPart(face, shown, from);
  return {
    transform: `rotateY(${faceAngle(face, shown)}deg)`,
    backfaceVisibility: 'hidden',
    WebkitBackfaceVisibility: 'hidden',
    ...(moves ? {} : { visibility: 'hidden' as const }),
    transition: moves ? `transform ${SIDE_FLIP_MS}ms ${CARD_FLIP_EASE}` : 'none',
  };
}

// ── One card with two sides (the review's card) ─────────────────────────────
//
// The review's card is a real card: the front at the card's angle, the back
// half a turn on from it. Each turn adds or takes away half a turn, so it can
// turn either way from either side (a tab follows the capture guide's way, a
// flick the finger's) without a face ever jumping round.

/** A half turn about the vertical axis: +1 brings the left edge towards the person and over to the right, -1 the right edge over to the left. */
export type TurnWay = 1 | -1;

/** The card's angle with side `shown` towards the person, before it has turned at all. */
export const restingCardAngle = (shown: number): number => (shown > 0 ? 180 : 0);

/** A tab's turn: the capture guide's way going on to the back, the other way coming back. */
export const tabTurnWay = (from: number, to: number): TurnWay => (to > from ? 1 : -1);

/** Side `side` (0 front, 1 back) of a card at `angle`: the turn, or under reduced motion a cross-fade. */
export function cardSideStyle(
  side: number,
  angle: number,
  shown: number,
  reduceMotion: boolean,
): {
  transform?: string;
  backfaceVisibility?: 'hidden';
  WebkitBackfaceVisibility?: 'hidden';
  opacity?: number;
  transition: string;
} {
  if (reduceMotion) {
    return { opacity: side === shown ? 1 : 0, transition: `opacity ${CARD_FLIP_FADE_MS}ms ease` };
  }
  return {
    transform: `rotateY(${angle + side * 180}deg)`,
    backfaceVisibility: 'hidden',
    WebkitBackfaceVisibility: 'hidden',
    transition: `transform ${SIDE_FLIP_MS}ms ${CARD_FLIP_EASE}`,
  };
}

// ── A flick on the review's card ────────────────────────────────────────────

/** A press that moves less than this is still a tap that opens the viewer. */
export const FLICK_SLOP = 8;
/** Sideways this far turns the card at any speed. */
export const FLICK_DISTANCE = 56;
/** Or this far, quickly (px/ms: 250 points a second, the Flutter SDK's flick). */
export const FLICK_MIN_DISTANCE = 24;
export const FLICK_VELOCITY = 0.25;

/**
 * The way a finger (or a mouse drag) went across the card, if it was a flick:
 * -1 to the left, 1 to the right, null for a tap, a scroll or a short drag.
 * It must be mostly sideways, so scrolling the page past the card never turns it.
 */
export function flickWay(dx: number, dy: number, ms: number): TurnWay | null {
  const ax = Math.abs(dx);
  if (ax < FLICK_MIN_DISTANCE || ax < Math.abs(dy) * 1.5) return null;
  if (ax < FLICK_DISTANCE && ax / Math.max(1, ms) < FLICK_VELOCITY) return null;
  return dx < 0 ? -1 : 1;
}

/**
 * The side a flick shows, as pages turn: towards the start of the line (left,
 * or right in a right-to-left language) the back, towards the end the front.
 */
export function flickSide(way: TurnWay, rtl = false): number {
  const towardsStart = rtl ? way > 0 : way < 0;
  return towardsStart ? 1 : 0;
}
