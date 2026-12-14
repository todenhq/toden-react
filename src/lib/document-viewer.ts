// ─── The document viewer's geometry (components/DocumentViewer) ─────────────
//
// Zoom, pan and quarter turns of a picture inside the viewer's stage, kept pure
// so the bounds are unit-tested. The picture is laid out once, fitted upright
// inside the stage; a turn and the zoom are both carried by one transform on
// it, so a turn animates as a single compositor transition. Turning only ever
// changes the view: the stored photo is never touched.
//
// Points are in pixels from the stage's centre; `pan` moves the picture's
// centre from the stage's centre.

export interface Size {
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface ViewState {
  /** 1 is the picture fitted to the stage. */
  zoom: number;
  pan: Point;
  /** Clockwise quarter turns, counted on (not wrapped) so every turn animates clockwise. */
  turns: number;
}

/** Fitted: the whole picture in view. */
export const MIN_ZOOM = 1;
/** Close enough to read small print on a card, not so close it is only pixels. */
export const MAX_ZOOM = 5;
/** A double tap zooms here, about the point tapped. */
export const DOUBLE_TAP_ZOOM = 2.5;
/** The + and - buttons multiply or divide by this. */
export const ZOOM_STEP = 1.6;
/**
 * Clear space between the fitted picture and the stage's edge: none. The stage
 * already sits clear of the title bar above and the hint and controls below,
 * so a fitted picture fills it, as the mobile SDKs' viewers do (user,
 * 2026-12-11: a 16px margin on every side kept a page well short of the room
 * it had, on a short window most of all).
 */
export const VIEWER_INSET = 0;

export const FIT_VIEW: ViewState = { zoom: 1, pan: { x: 0, y: 0 }, turns: 0 };

export const clampZoom = (zoom: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/** True once the picture is meaningfully past fitted. */
export const isZoomed = (zoom: number): boolean => zoom > MIN_ZOOM + 0.01;

/** The picture's upright size on screen: contained in the stage, inside the margin. */
export function fittedSize(natural: Size, stage: Size, inset = VIEWER_INSET): Size {
  if (!(natural.w > 0) || !(natural.h > 0)) return { w: 0, h: 0 };
  const sw = Math.max(1, stage.w - 2 * inset);
  const sh = Math.max(1, stage.h - 2 * inset);
  const s = Math.min(sw / natural.w, sh / natural.h);
  return { w: natural.w * s, h: natural.h * s };
}

const sideways = (turns: number): boolean => Math.abs(turns) % 2 === 1;

/**
 * The extra scale a turned picture needs to fit again: turned a quarter, its
 * width on screen is its height. 1 when upright.
 */
export function turnFitScale(fitted: Size, stage: Size, turns: number, inset = VIEWER_INSET): number {
  if (!sideways(turns) || !(fitted.w > 0) || !(fitted.h > 0)) return 1;
  const sw = Math.max(1, stage.w - 2 * inset);
  const sh = Math.max(1, stage.h - 2 * inset);
  const upright = Math.min(sw / fitted.w, sh / fitted.h);
  return Math.min(sw / fitted.h, sh / fitted.w) / upright;
}

/** The picture's box on screen as shown: turned, fitted again and zoomed. */
export function shownSize(fitted: Size, stage: Size, view: ViewState): Size {
  const k = turnFitScale(fitted, stage, view.turns) * view.zoom;
  return sideways(view.turns) ? { w: fitted.h * k, h: fitted.w * k } : { w: fitted.w * k, h: fitted.h * k };
}

/** The pan kept so the picture never leaves a gap at an edge it covers; centred where it is smaller. */
export function clampPan(pan: Point, shown: Size, stage: Size): Point {
  const maxX = Math.max(0, (shown.w - stage.w) / 2);
  const maxY = Math.max(0, (shown.h - stage.h) / 2);
  const c = (v: number, max: number) => (max === 0 ? 0 : Math.min(max, Math.max(-max, v)));
  return { x: c(pan.x, maxX), y: c(pan.y, maxY) };
}

/**
 * The view zoomed to `zoom` so that what was under `from` ends up under `to`
 * (both from the stage's centre). One point for a tap, a wheel or a button;
 * a pinch passes the fingers' midpoint at its start and now, which pans too.
 */
export function zoomAbout(
  view: ViewState,
  zoom: number,
  from: Point,
  to: Point,
  fitted: Size,
  stage: Size,
): ViewState {
  const next = clampZoom(zoom);
  const k = next / view.zoom;
  const pan = { x: to.x - (from.x - view.pan.x) * k, y: to.y - (from.y - view.pan.y) * k };
  const shown = shownSize(fitted, stage, { ...view, zoom: next });
  return { ...view, zoom: next, pan: clampPan(pan, shown, stage) };
}

/** The view moved by (dx, dy), kept in bounds. */
export function panBy(view: ViewState, dx: number, dy: number, fitted: Size, stage: Size): ViewState {
  const shown = shownSize(fitted, stage, view);
  return { ...view, pan: clampPan({ x: view.pan.x + dx, y: view.pan.y + dy }, shown, stage) };
}

/** A double tap: in to DOUBLE_TAP_ZOOM about the point, or back to fitted. */
export function doubleTapView(view: ViewState, at: Point, fitted: Size, stage: Size): ViewState {
  if (isZoomed(view.zoom)) return { ...view, zoom: MIN_ZOOM, pan: { x: 0, y: 0 } };
  return zoomAbout(view, DOUBLE_TAP_ZOOM, at, at, fitted, stage);
}

/** The + button: one step in, about the centre. */
export function stepIn(view: ViewState, fitted: Size, stage: Size): ViewState {
  const o = { x: 0, y: 0 };
  return zoomAbout(view, view.zoom * ZOOM_STEP, o, o, fitted, stage);
}

/** The - button: one step out, about the centre, snapping to fitted when close. */
export function stepOut(view: ViewState, fitted: Size, stage: Size): ViewState {
  const target = view.zoom / ZOOM_STEP;
  if (target < MIN_ZOOM + 0.05) return { ...view, zoom: MIN_ZOOM, pan: { x: 0, y: 0 } };
  const o = { x: 0, y: 0 };
  return zoomAbout(view, target, o, o, fitted, stage);
}

/** Rotate: a quarter clockwise, the zoom back to fitted. */
export function rotateView(view: ViewState): ViewState {
  return { zoom: MIN_ZOOM, pan: { x: 0, y: 0 }, turns: view.turns + 1 };
}

/** Fitted, centred and upright: how a side is shown before the card turns over. */
export function viewAtRest(view: ViewState): boolean {
  return !isZoomed(view.zoom) && view.pan.x === 0 && view.pan.y === 0 && ((view.turns % 4) + 4) % 4 === 0;
}

/**
 * The view put back to rest before the card turns over: fitted, centred, and
 * upright by turning on clockwise to the next whole turn, so it never spins
 * back the way it came.
 */
export function restingView(view: ViewState): ViewState {
  return { zoom: MIN_ZOOM, pan: { x: 0, y: 0 }, turns: Math.ceil(view.turns / 4) * 4 };
}

/** Fit to screen: the whole picture in view, as it is turned. */
export function fitView(view: ViewState): ViewState {
  return { ...view, zoom: MIN_ZOOM, pan: { x: 0, y: 0 } };
}

/** The wheel's zoom factor for one event: smooth on a trackpad, a step on a mouse. */
export function wheelZoomFactor(deltaY: number): number {
  const d = Math.max(-100, Math.min(100, deltaY));
  return Math.exp(-d * 0.0025);
}

/** The picture's transform: moved, turned and scaled about its own centre. */
export function viewTransform(view: ViewState, fitted: Size, stage: Size, dragY = 0): string {
  const k = turnFitScale(fitted, stage, view.turns) * view.zoom;
  const r = (v: number) => Number(v.toFixed(3));
  return `translate(${r(view.pan.x)}px, ${r(view.pan.y + dragY)}px) rotate(${view.turns * 90}deg) scale(${r(k)})`;
}

// ── Swipe down to close (a finger, fitted only) ─────────────────────────────

/** How far down the picture has been pulled, 0..1 of the way to closing for certain. */
export function swipeProgress(dy: number, stageHeight: number): number {
  if (!(stageHeight > 0)) return 0;
  return Math.min(1, Math.max(0, dy / (stageHeight * 0.4)));
}

/** A pull far enough, or a quick flick, closes the viewer. `velocity` is px/ms downward. */
export function swipeCloses(dy: number, velocity: number, stageHeight: number): boolean {
  if (dy <= 0) return false;
  return dy > Math.min(160, stageHeight * 0.22) || (velocity > 0.6 && dy > 32);
}

/** Two taps this close in time and place are a double tap. */
export const DOUBLE_TAP_MS = 300;
export const DOUBLE_TAP_SLOP = 24;
/** A press that moves less than this is a tap, not a drag. */
export const TAP_SLOP = 8;

export function isDoubleTap(
  prev: { t: number; x: number; y: number } | null,
  now: { t: number; x: number; y: number },
): boolean {
  if (!prev) return false;
  return now.t - prev.t <= DOUBLE_TAP_MS && Math.hypot(now.x - prev.x, now.y - prev.y) <= DOUBLE_TAP_SLOP;
}
