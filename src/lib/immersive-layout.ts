// ─── The full-screen document camera's layout, as numbers ───────────────────
//
// The overlay (components/viewfinder) draws from these, and immersiveBand
// (document-turn.ts) reserves the space they take, so the guide the overlay
// draws, the guide the crop cuts and the sample drawn in it are the same
// rectangle. Change a control's size here, never only in the component.
//
// Mirrors the React Native SDK's capture/immersiveLayout.ts verbatim: change
// both together.
//
// An 8px rhythm throughout:
//
//   topInset + 16  top bar: back, document pill, side badge (44 high)
//          + 12    the instruction, up to 2 lines
//          + 16    the guide
//          ...
//          + 24    the bottom row: upload, shutter, torch, with captions
//   bottomInset + 16
//
// On the web the insets are `env(safe-area-inset-*)`: the overlay positions
// with `safeTop` / `safeBottom` below, and measures the same insets in pixels
// for the band.

/** From the top safe inset to the top bar: the side margin, so the top row sits as far from the top as from the sides (user, 2026-12-11). */
export const TOP_BAR_OFFSET = 16;
/** Height of the top bar's controls, and the smallest touch target. */
export const TOP_BAR_HEIGHT = 44;
/** Left and right margin of the top bar. */
export const SIDE_MARGIN = 16;
/** Between the top bar's items. */
export const TOP_BAR_GAP = 8;

/** From the top bar to the instruction. */
export const HINT_GAP = 12;
/** The instruction's text: 15 on a 20 line, at most 2 lines. */
export const HINT_LINE_HEIGHT = 20;
export const HINT_MAX_LINES = 2;
export const HINT_PADDING_V = 10;
/** The instruction at its tallest. */
export const HINT_MAX_HEIGHT = HINT_MAX_LINES * HINT_LINE_HEIGHT + 2 * HINT_PADDING_V;

/** Clear space between the instruction and the guide. */
export const GUIDE_GAP_BELOW_HINT = 16;
/** Clear space between the top bar and a turned guide (its hint is beside it). */
export const GUIDE_GAP_BELOW_TOP_BAR = 16;
/** Clear space between the guide and the bottom row. */
export const GUIDE_GAP_ABOVE_CONTROLS = 24;

/** From the bottom safe inset to the bottom row. */
export const BOTTOM_OFFSET = 16;
export const SHUTTER_SIZE = 80;
/** Upload and torch: round, either side of the shutter. */
export const SIDE_BUTTON_SIZE = 52;
export const CAPTION_GAP = 6;
export const CAPTION_LINE_HEIGHT = 16;
/**
 * The bottom row's height: side buttons are centred on the shutter and their
 * captions hang below, so the row runs from the shutter's top to whichever
 * reaches lower, the shutter or a caption.
 */
export const BOTTOM_ROW_HEIGHT =
  SHUTTER_SIZE / 2 + Math.max(SHUTTER_SIZE / 2, SIDE_BUTTON_SIZE / 2 + CAPTION_GAP + CAPTION_LINE_HEIGHT);

/** The top bar's top edge. */
export function topBarTop(topInset: number): number {
  return topInset + TOP_BAR_OFFSET;
}

/** The instruction's top edge, under the top bar. */
export function hintTop(topInset: number): number {
  return topBarTop(topInset) + TOP_BAR_HEIGHT + HINT_GAP;
}

/** The lowest the instruction reaches, at 2 lines. */
export function hintBottom(topInset: number): number {
  return hintTop(topInset) + HINT_MAX_HEIGHT;
}

/** The bottom row's top edge, measured up from the bottom of the view. */
export function bottomRowReserve(bottomInset: number): number {
  return bottomInset + BOTTOM_OFFSET + BOTTOM_ROW_HEIGHT;
}

/**
 * A CSS length `px` below the top safe inset: the helpers above with the inset
 * left to the browser, e.g. `safeTop(hintTop(0))`.
 */
export function safeTop(px: number): string {
  return `calc(env(safe-area-inset-top) + ${px}px)`;
}

/** A CSS length `px` above the bottom safe inset. */
export function safeBottom(px: number): string {
  return `calc(env(safe-area-inset-bottom) + ${px}px)`;
}

// ─── The same camera in the desktop window (web only) ───────────────────────
//
// On a desktop the document camera fills the modal's body as it fills a
// phone's screen (2026-12-11), with the same top bar, instruction and bottom
// row. Three things differ, none of them on a phone:
//
//   - the camera chooser sits at the start of the bottom row, level with the
//     shutter, and the close control takes its place at the end of the top bar
//     (the modal's header, which held close, is hidden);
//   - a one-line note rests just above the bottom row: how the photo is taken,
//     or what to do about the light;
//   - the guide is fitted into the band left between the instruction and that
//     note, so neither ever sits on it (a desktop window is far shorter for
//     its width than a phone).
//
// A webcam's frame is landscape, so a long document is never turned upright
// here; every guide is landscape.

/** The note above the bottom row: 13 on an 18 line, at most 2 lines. */
export const DESKTOP_NOTE_LINE_HEIGHT = 18;
export const DESKTOP_NOTE_MAX_LINES = 2;
export const DESKTOP_NOTE_PADDING_V = 8;
/** The slot the note may fill, at its tallest; also holds a 44 button. */
export const DESKTOP_NOTE_HEIGHT =
  DESKTOP_NOTE_MAX_LINES * DESKTOP_NOTE_LINE_HEIGHT + 2 * DESKTOP_NOTE_PADDING_V;
/** Between the note and the bottom row. */
export const DESKTOP_NOTE_GAP = 12;

/** The note's bottom edge, measured up from the bottom of the view. */
export function desktopNoteBottom(): number {
  return BOTTOM_OFFSET + BOTTOM_ROW_HEIGHT + DESKTOP_NOTE_GAP;
}

/**
 * The free band of a desktop camera view `height` tall that the guide is
 * fitted into (document-guide.ts GuideBand, `fitLandscape`): 16 under a
 * two-line instruction, 24 over the note. The overlay draws the guide, the
 * sample and the shutter's fallback crop from this one band.
 */
export function desktopGuideBand(height: number): { top: number; bottom: number; fitLandscape: true } {
  return {
    top: hintBottom(0) + GUIDE_GAP_BELOW_HINT,
    bottom: height - (desktopNoteBottom() + DESKTOP_NOTE_HEIGHT + GUIDE_GAP_ABOVE_CONTROLS),
    fitLandscape: true,
  };
}
