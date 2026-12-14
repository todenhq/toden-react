'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Loader2, Minimize2, Minus, Plus, RefreshCw, X, type AppIconComponent } from './icons';
import { SideTabs } from './SideTabs';
import { GLASS_CLASSES, IMMERSIVE_GLASS } from './viewfinder/immersive-glass';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useText } from '../i18n';
import {
  BOTTOM_OFFSET,
  CAPTION_GAP,
  CAPTION_LINE_HEIGHT,
  GUIDE_GAP_ABOVE_CONTROLS,
  SIDE_BUTTON_SIZE,
  SIDE_MARGIN,
  TOP_BAR_GAP,
  TOP_BAR_HEIGHT,
  TOP_BAR_OFFSET,
  safeBottom,
  safeTop,
} from '../lib/immersive-layout';
import { CARD_FLIP_PERSPECTIVE, faceStyle } from '../lib/card-flip';
import {
  FIT_VIEW,
  MAX_ZOOM,
  TAP_SLOP,
  doubleTapView,
  fitView,
  fittedSize,
  isDoubleTap,
  isZoomed,
  panBy,
  restingView,
  viewAtRest,
  rotateView,
  stepIn,
  stepOut,
  swipeCloses,
  swipeProgress,
  viewTransform,
  wheelZoomFactor,
  zoomAbout,
  type Point,
  type Size,
  type ViewState,
} from '../lib/document-viewer';
import { usePortalHost } from '../lib/sdk-frame-context';
import { useThemeVars } from '../lib/theme-context';
import { cn } from '../lib/utils';

// ─── The document viewer ─────────────────────────────────────────────────────
//
// What a document tile opens (components/DocumentTile): the picture on the
// crop screen's black stage, with the crop screen's controls, so the two read
// as one family (ImageCropper's immersive layout: a centred title with a round
// glass Close at its end, on the right (on the left right to left: user,
// 2026-12-09), round glass buttons with captions under them at the foot, the
// same 8px rhythm clear of the safe areas).
//
// Zoom by pinching, double-tapping (in about the point, or back to fit), the
// wheel or a trackpad pinch, and the + / - buttons; pan by dragging when
// zoomed; the zoom stays between fitted and MAX_ZOOM. Rotate turns the VIEW a
// quarter clockwise, animated, and the zoom goes back to fit; the photo that is
// sent is never touched. Swipe a fitted picture down to close it on a touch
// screen. Front / Back switch in the review's tabs (components/SideTabs), and
// the switch turns the card over (lib/card-flip), as the capture guide's sample
// card turns: the view goes back to fitted and upright first, then the side
// shown turns away and the other comes round.
//
// A modal dialog (Radix): focus is trapped inside and returns to the tile on
// close, Escape closes it, and it covers the whole screen, over the SDK window
// (2026-12-12), its close at the screen's top right.
//
// Fitted, the picture fills the whole stage, the room between the title bar
// and the hint, contained and never cropped (user, 2026-12-11).
//
// Geometry: lib/document-viewer.ts.

/** The turn and the zoom steps: the crop screen's quarter turn and curve. */
const MOTION_MS = 280;
const EASE_OUT = 'cubic-bezier(0.33, 1, 0.68, 1)';
/** Swiped away: faster out than anything came in. */
const LEAVE_MS = 180;
const HELP = 'rgba(255,255,255,0.7)';
/** Arrow keys move a zoomed picture this far. */
const KEY_PAN = 48;

export interface ViewerPage {
  key: string;
  /** The title while this picture is shown, and its name in the switch ("Front"). */
  label: string;
  src: string;
  /** The picture's description for a screen reader. */
  alt: string;
}

export interface DocumentViewerProps {
  pages: ViewerPage[];
  /** The page open, or null for closed. */
  index: number | null;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  /** The name of the switch between pictures. Defaults to the document's sides. */
  switchLabel?: string;
}

export function DocumentViewer({ pages, index, onIndexChange, onClose, switchLabel }: DocumentViewerProps) {
  const portalHost = usePortalHost();
  const themeVars = useThemeVars();
  const open = index !== null && index >= 0 && index < pages.length;
  // Always the whole screen, over the SDK window too, its close at the screen's
  // top right (user, 2026-12-12): a document is looked at closely, and inside
  // the window it was drawn small.
  const place = 'fixed inset-0 h-dvh';
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPrimitive.Portal container={portalHost ?? undefined}>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          style={themeVars}
          className={cn('verification-root z-[60] flex flex-col text-white focus:outline-none motion-safe:animate-fade-in', place)}
        >
          {open && (
            <ViewerBody pages={pages} index={index} onIndexChange={onIndexChange} onClose={onClose} switchLabel={switchLabel} />
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

type Gesture =
  | { kind: 'pan'; id: number; x: number; y: number; view: ViewState }
  | { kind: 'pinch'; dist: number; mid: Point; view: ViewState }
  | { kind: 'swipe'; id: number; y: number; lastY: number; lastT: number; velocity: number }
  | null;

/** The viewer's contents, inside a Dialog root. Exported for the presentation tests (no portal on a server render). */
export function ViewerBody({
  pages,
  index,
  onIndexChange,
  onClose,
  switchLabel,
}: {
  pages: ViewerPage[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  switchLabel?: string;
}) {
  const t = useText();
  const page = pages[index];
  const reduceMotion = usePrefersReducedMotion();
  const rotateHintId = useId();
  const stageId = useId();
  const tabsId = useId();
  const twoOrMore = pages.length > 1;
  const stageRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Size | null>(null);
  // Each picture's own size, once read.
  const [naturals, setNaturals] = useState<Record<string, Size>>({});
  const natural = naturals[page.key] ?? null;
  const setNatural = (key: string, size: Size) =>
    setNaturals((prev) => (prev[key]?.w === size.w && prev[key]?.h === size.h ? prev : { ...prev, [key]: size }));
  const [view, setViewState] = useState<ViewState>(FIT_VIEW);
  const [animated, setAnimated] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [leaving, setLeaving] = useState(false);
  // A new picture starts fitted and upright, from its first frame (set while
  // rendering, so it never draws once with the last picture's zoom).
  const [viewOf, setViewOf] = useState(page.key);
  // The face turning away, so only it and the one arriving move.
  const [turn, setTurn] = useState<{ from: number | null; to: number }>({ from: null, to: index });
  if (viewOf !== page.key) {
    setViewOf(page.key);
    setViewState(FIT_VIEW);
    setAnimated(false);
    setDragY(0);
  }
  if (turn.to !== index) setTurn({ from: turn.to, to: index });
  // The side asked for while the view goes back to fitted before the turn.
  const [asked, setAsked] = useState<number | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const touch = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches, []);

  const setView = useCallback((next: ViewState, animate: boolean) => {
    setAnimated(animate);
    setViewState(next);
  }, []);

  // The stage's size, again whenever it changes (a phone turned, the window resized).
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) setStage((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fitted = useMemo(() => (natural && stage ? fittedSize(natural, stage) : null), [natural, stage]);
  const ready = !!fitted && !!stage && fitted.w > 0;

  // Stage-relative point, from the stage's centre.
  const toStage = (clientX: number, clientY: number): Point => {
    const r = stageRef.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    return { x: clientX - r.left - r.width / 2, y: clientY - r.top - r.height / 2 };
  };

  const act = (fn: (v: ViewState, f: Size, s: Size) => ViewState) => {
    if (!fitted || !stage) return;
    setView(fn(viewRef.current, fitted, stage), !reduceMotion);
  };
  const zoomInNow = () => act(stepIn);
  const zoomOutNow = () => act(stepOut);
  const rotateNow = () => act((v) => rotateView(v));
  const fitNow = () => act((v) => fitView(v));

  // ── Wheel and trackpad pinch: zoom about the pointer ─────────────────────
  // A native listener, because React's wheel listener is passive and a
  // trackpad pinch (a wheel with ctrlKey) would otherwise zoom the whole page.
  const geometryRef = useRef<{ fitted: Size | null; stage: Size | null }>({ fitted: null, stage: null });
  geometryRef.current = { fitted, stage };
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const { fitted: f, stage: s } = geometryRef.current;
      if (!f || !s) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const at = { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
      const v = viewRef.current;
      setView(zoomAbout(v, v.zoom * wheelZoomFactor(e.deltaY), at, at, f, s), false);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [setView]);

  // ── Pointers: pan, pinch, double tap, swipe down ────────────────────────
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture>(null);
  const press = useRef<{ x: number; y: number; moved: boolean; type: string } | null>(null);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (leaveTimer.current) clearTimeout(leaveTimer.current);
    if (sideTimer.current) clearTimeout(sideTimer.current);
  }, []);

  // Another side: back to fitted and upright first (animated, when the view
  // had moved), then the card turns over to it.
  const selectSide = (next: number) => {
    if (sideTimer.current) clearTimeout(sideTimer.current);
    sideTimer.current = null;
    if (next === index) {
      setAsked(null);
      return;
    }
    const v = viewRef.current;
    if (reduceMotion || viewAtRest(v)) {
      setAsked(null);
      onIndexChange(next);
      return;
    }
    setAsked(next);
    setView(restingView(v), true);
    sideTimer.current = setTimeout(() => {
      sideTimer.current = null;
      setAsked(null);
      onIndexChange(next);
    }, MOTION_MS);
  };

  const startPinch = () => {
    const [a, b] = [...pointers.current.values()];
    gesture.current = {
      kind: 'pinch',
      dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      mid: toStage((a.x + b.x) / 2, (a.y + b.y) / 2),
      view: viewRef.current,
    };
    setDragY(0);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ready || leaving) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      press.current = null;
      startPinch();
      return;
    }
    if (pointers.current.size > 2) return;
    press.current = { x: e.clientX, y: e.clientY, moved: false, type: e.pointerType };
    const v = viewRef.current;
    if (isZoomed(v.zoom)) {
      gesture.current = { kind: 'pan', id: e.pointerId, x: e.clientX, y: e.clientY, view: v };
    } else if (e.pointerType !== 'mouse') {
      gesture.current = { kind: 'swipe', id: e.pointerId, y: e.clientY, lastY: e.clientY, lastT: e.timeStamp, velocity: 0 };
    } else {
      gesture.current = null;
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId) || !fitted || !stage) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = press.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP_SLOP) p.moved = true;
    const g = gesture.current;
    if (!g) return;
    if (g.kind === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const mid = toStage((a.x + b.x) / 2, (a.y + b.y) / 2);
      setView(zoomAbout(g.view, g.view.zoom * (dist / g.dist), g.mid, mid, fitted, stage), false);
    } else if (g.kind === 'pan' && g.id === e.pointerId) {
      setView(panBy(g.view, e.clientX - g.x, e.clientY - g.y, fitted, stage), false);
    } else if (g.kind === 'swipe' && g.id === e.pointerId && p?.moved) {
      const dt = Math.max(1, e.timeStamp - g.lastT);
      g.velocity = (e.clientY - g.lastY) / dt;
      g.lastY = e.clientY;
      g.lastT = e.timeStamp;
      setAnimated(false);
      setDragY(Math.max(0, e.clientY - g.y));
    }
  };

  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const g = gesture.current;
    if (g?.kind === 'pinch') {
      // One finger left on the glass carries on as a pan from where the pinch ended.
      const rest = [...pointers.current.entries()][0];
      gesture.current =
        rest && isZoomed(viewRef.current.zoom)
          ? { kind: 'pan', id: rest[0], x: rest[1].x, y: rest[1].y, view: viewRef.current }
          : null;
      return;
    }
    gesture.current = null;
    if (g?.kind === 'swipe' && stage) {
      const dy = Math.max(0, e.clientY - g.y);
      if (e.type !== 'pointercancel' && swipeCloses(dy, g.velocity, stage.h)) {
        leave();
        return;
      }
      setAnimated(!reduceMotion);
      setDragY(0);
    }
    const p = press.current;
    press.current = null;
    if (!p || p.moved || e.type === 'pointercancel' || !fitted || !stage) return;
    // A tap: a second one close by in time and place is a double tap.
    const tap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    if (isDoubleTap(lastTap.current, tap)) {
      lastTap.current = null;
      setView(doubleTapView(viewRef.current, toStage(e.clientX, e.clientY), fitted, stage), !reduceMotion);
    } else {
      lastTap.current = tap;
    }
  };

  // Swiped away: the picture carries on down as the stage fades, then closes.
  const leave = () => {
    if (reduceMotion || !stage) {
      onClose();
      return;
    }
    setLeaving(true);
    setAnimated(true);
    setDragY(stage.h);
    leaveTimer.current = setTimeout(onClose, LEAVE_MS);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // The side tabs' own arrows are theirs.
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const v = viewRef.current;
    if (e.key === '+' || e.key === '=') zoomInNow();
    else if (e.key === '-' || e.key === '_') zoomOutNow();
    else if (e.key === '0') fitNow();
    else if (e.key === 'r' || e.key === 'R') rotateNow();
    else if (e.key.startsWith('Arrow') && isZoomed(v.zoom) && fitted && stage) {
      const d = { ArrowLeft: [KEY_PAN, 0], ArrowRight: [-KEY_PAN, 0], ArrowUp: [0, KEY_PAN], ArrowDown: [0, -KEY_PAN] }[e.key];
      if (!d) return;
      setView(panBy(v, d[0], d[1], fitted, stage), !reduceMotion);
    } else return;
    e.preventDefault();
  };

  const progress = stage ? swipeProgress(dragY, stage.h) : 0;
  const zoomed = isZoomed(view.zoom);
  const chromeFade = { opacity: 1 - progress, transition: animated && !reduceMotion ? `opacity ${MOTION_MS}ms ${EASE_OUT}` : undefined };
  const transition = animated && !reduceMotion ? `transform ${leaving ? LEAVE_MS : MOTION_MS}ms ${EASE_OUT}` : 'none';

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onKeyDown={onKeyDown}
      style={{ backgroundColor: `rgba(0,0,0,${1 - progress * 0.75})` }}
    >
      {/* Top bar: an empty slot that keeps the title centred, the side's name,
          and Close at the end (the right; the left right to left). */}
      <div
        className="flex shrink-0 items-center"
        style={{
          ...chromeFade,
          marginTop: safeTop(TOP_BAR_OFFSET),
          height: TOP_BAR_HEIGHT,
          gap: TOP_BAR_GAP,
          paddingLeft: SIDE_MARGIN,
          paddingRight: SIDE_MARGIN,
        }}
      >
        <div aria-hidden="true" className="shrink-0" style={{ width: TOP_BAR_HEIGHT, height: TOP_BAR_HEIGHT }} />
        <DialogPrimitive.Title
          className="min-w-0 flex-1 truncate text-center text-[16px] font-semibold leading-[22px]"
          style={{ color: IMMERSIVE_GLASS.text }}
        >
          {page.label}
        </DialogPrimitive.Title>
        <DialogPrimitive.Close
          aria-label={t('common.close')}
          data-viewer-close
          className={cn(
            'flex shrink-0 items-center justify-center rounded-full transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70',
            GLASS_CLASSES,
          )}
          style={{ width: TOP_BAR_HEIGHT, height: TOP_BAR_HEIGHT }}
        >
          <X size={20} aria-hidden />
        </DialogPrimitive.Close>
      </div>

      {twoOrMore && (
        <div className="flex shrink-0 justify-center" style={{ ...chromeFade, marginTop: 12 }}>
          <SideTabs
            tone="glass"
            tabs={pages.map((p) => ({ key: p.key, label: p.label }))}
            selected={asked ?? index}
            onSelect={selectSide}
            label={switchLabel ?? t('uploadDocument.viewer.sides')}
            panelId={stageId}
            idPrefix={tabsId}
          />
        </div>
      )}

      {/* The stage: every touch on it is the viewer's. */}
      <div
        ref={stageRef}
        data-viewer-stage
        {...(twoOrMore ? { id: stageId, role: 'tabpanel', 'aria-labelledby': `${tabsId}-${page.key}` } : {})}
        className={cn(
          // With the hint put away on a short window, the stage keeps a gap above the controls.
          'relative min-h-0 flex-1 touch-none select-none overflow-hidden [@media(max-height:480px)]:mb-4',
          ready && (zoomed ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'),
        )}
        // The depth the sides turn in: the capture guide's (lib/card-flip).
        style={{ marginTop: 12, perspective: twoOrMore ? `${CARD_FLIP_PERSPECTIVE}px` : undefined }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        {!ready && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 size={24} className="animate-spin text-white" aria-hidden />
          </div>
        )}
        {pages.map((p, i) => {
          const current = i === index;
          const own = naturals[p.key];
          const fit = own && stage ? fittedSize(own, stage) : null;
          return (
            // Each side is a face turning about the stage's upright centre line.
            <div
              key={p.key}
              data-viewer-face={p.key}
              aria-hidden={current ? undefined : true}
              className="pointer-events-none absolute inset-0"
              style={twoOrMore ? faceStyle(i, index, turn.from, reduceMotion) : undefined}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.src}
                alt={current ? p.alt : ''}
                draggable={false}
                ref={(img) => {
                  // A cached picture can be complete before its load handler is attached.
                  if (img?.complete && img.naturalWidth && !naturals[p.key]) setNatural(p.key, { w: img.naturalWidth, h: img.naturalHeight });
                }}
                onLoad={(e) => setNatural(p.key, { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                className="pointer-events-none absolute max-w-none select-none motion-safe:animate-fade-in"
                style={
                  fit && stage && fit.w > 0
                    ? {
                        left: (stage.w - fit.w) / 2,
                        top: (stage.h - fit.h) / 2,
                        width: fit.w,
                        height: fit.h,
                        // Only the side shown carries the zoom, the turn and the pull down.
                        transform: current ? viewTransform(view, fit, stage, dragY) : viewTransform(FIT_VIEW, fit, stage),
                        transformOrigin: '50% 50%',
                        transition: current ? transition : 'none',
                        willChange: 'transform',
                      }
                    : { left: 0, top: 0, opacity: 0 }
                }
              />
            </div>
          );
        })}
      </div>

      {/* On a short window (a phone on its side) the hint gives its room to
          the picture and is kept for a screen reader: the buttons are captioned. */}
      <p
        className="shrink-0 text-center text-[14px] leading-5 [@media(max-height:480px)]:sr-only"
        style={{
          ...chromeFade,
          color: HELP,
          paddingLeft: SIDE_MARGIN,
          paddingRight: SIDE_MARGIN,
          marginTop: 12,
          marginBottom: GUIDE_GAP_ABOVE_CONTROLS,
        }}
      >
        {t(touch ? 'uploadDocument.viewer.helpTouch' : 'uploadDocument.viewer.helpMouse')}
      </p>

      {/* Bottom bar: the crop screen's round glass buttons, each with its caption. */}
      <div
        className="flex shrink-0 items-start justify-center"
        style={{
          ...chromeFade,
          gap: 24,
          paddingLeft: SIDE_MARGIN,
          paddingRight: SIDE_MARGIN,
          paddingBottom: CAPTION_GAP + CAPTION_LINE_HEIGHT,
          marginBottom: safeBottom(BOTTOM_OFFSET),
        }}
      >
        <RoundControl
          icon={Minus}
          caption={t('uploadDocument.viewer.zoomOut')}
          onClick={zoomOutNow}
          disabled={!ready || !zoomed}
        />
        <RoundControl
          icon={Plus}
          caption={t('uploadDocument.viewer.zoomIn')}
          onClick={zoomInNow}
          disabled={!ready || view.zoom >= MAX_ZOOM - 0.01}
        />
        <RoundControl
          icon={RefreshCw}
          caption={t('uploadDocument.viewer.rotate')}
          onClick={rotateNow}
          disabled={!ready}
          describedBy={rotateHintId}
        />
        <RoundControl
          icon={Minimize2}
          caption={t('uploadDocument.viewer.fit')}
          label={t('uploadDocument.viewer.fitLabel')}
          onClick={fitNow}
          disabled={!ready || (!zoomed && view.pan.x === 0 && view.pan.y === 0)}
        />
        <span id={rotateHintId} className="sr-only">
          {t('uploadDocument.viewer.rotateHint')}
        </span>
      </div>
    </div>
  );
}

/** A round glass button with its caption under it, as the crop screen's Rotate. */
function RoundControl({
  icon: Icon,
  caption,
  label = caption,
  onClick,
  disabled,
  describedBy,
}: {
  icon: AppIconComponent;
  caption: string;
  label?: string;
  onClick: () => void;
  disabled: boolean;
  describedBy?: string;
}) {
  return (
    <div className="relative shrink-0" style={{ width: SIDE_BUTTON_SIZE, height: SIDE_BUTTON_SIZE }}>
      <button
        type="button"
        // aria-disabled, not disabled: a button that disables itself as it is
        // pressed (Fit, a last zoom step) would drop the focus out of the dialog.
        onClick={disabled ? undefined : onClick}
        aria-disabled={disabled || undefined}
        aria-label={label}
        aria-describedby={describedBy}
        className={cn(
          'flex items-center justify-center rounded-full transition-[background-color,opacity] duration-150 aria-disabled:cursor-default',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black',
          GLASS_CLASSES,
        )}
        style={{ width: SIDE_BUTTON_SIZE, height: SIDE_BUTTON_SIZE, opacity: disabled ? 0.45 : 1 }}
      >
        <Icon size={22} aria-hidden />
      </button>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute whitespace-nowrap text-center text-[12px] font-medium"
        style={{
          top: SIDE_BUTTON_SIZE + CAPTION_GAP,
          left: -SIDE_BUTTON_SIZE,
          right: -SIDE_BUTTON_SIZE,
          lineHeight: `${CAPTION_LINE_HEIGHT}px`,
          color: IMMERSIVE_GLASS.caption,
          opacity: disabled ? 0.6 : 1,
        }}
      >
        {caption}
      </span>
    </div>
  );
}
