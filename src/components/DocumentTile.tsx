'use client';

import React, { useEffect, useRef, useState, type CSSProperties } from 'react';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import {
  CARD_FLIP_PERSPECTIVE,
  FLICK_SLOP,
  cardSideStyle,
  flickWay,
  restingCardAngle,
  tabTurnWay,
  type TurnWay,
} from '../lib/card-flip';
import {
  CARD_CORNER,
  DEFAULT_CORNER_CAP,
  TILE_RING,
  TILE_RING_REACH,
  parseCornerCap,
  photoAspect,
  tileCornerRadius,
  tileRing,
} from '../lib/document-card';
import { cn } from '../lib/utils';

// ─── A captured document as the card it is ──────────────────────────────────
//
// The review's picture, drawn as the console's result page draws a document
// (user, 2026-12-09): its label above it as a small muted caption, and the
// photo itself the card, in the document's own shape, filling it, with a real
// ID card's corners for that shape, so it reads as the document rather than a
// picture in a box. The selfie window's fine ring stands a clear gap outside
// it, cut into the same four parts and following the card's corners. One soft
// band of light passes across it as it first appears; none under reduced
// motion. The whole card is the button that opens the viewer.
//
// A two-sided document is ONE card with both sides as its faces (user,
// 2026-12-09: "keep one and add the tab"): choosing the other side turns the
// card over as the capture guide's sample card turns (lib/card-flip), inside
// the ring, which stays still as the window it is. A sideways flick on the
// card turns it too, the way the finger went; a tap still opens the viewer.

/** The light passing once: slow and soft, as light catches a laminate (the result page's). */
const SWEEP_MS = 1100;
const SWEEP_DELAY_MS = 250;
const SWEEP_EASE = 'cubic-bezier(0.45, 0, 0.25, 1)';
/** A share as a CSS percentage, without float noise. */
const pct = (share: number) => `${Number((share * 100).toFixed(2))}%`;
/** The workflow's corner cap, as CSS. */
const CAP = `var(--verification-radius-xl, ${DEFAULT_CORNER_CAP}px)`;

/** One side of the card. */
export interface TileFace {
  key: string;
  src: string;
  /** The picture's description for a screen reader. */
  alt: string;
  /** The open button's accessible name while this side is shown ("View the front larger"). */
  viewLabel: string;
}

interface TileCommon {
  /** The caption above the card ("Front", "Back", the document's name). */
  label?: string;
  /** In place of the caption: what stands above the card (the review's Front / Back tabs). */
  header?: React.ReactNode;
  onOpen: () => void;
  /** Width over height. Left out, the photo's own shape is used once it has loaded. */
  aspect?: number;
  /** `card`: a real ID card's corners. `soft`: one even radius (a page, a photo). */
  corners?: 'card' | 'soft';
  /** The tallest the card is drawn; its width follows from the shape. */
  maxHeight?: number;
  /** Drawn over the card, unclipped by the button (an upload's progress). */
  overlay?: React.ReactNode;
  /** Beside the caption, at its end. */
  captionEnd?: React.ReactNode;
  /** Props for the card's frame (a tab panel's role and name). */
  frameProps?: React.HTMLAttributes<HTMLDivElement>;
  className?: string;
}

interface TwoSided {
  /** The document's two sides, front first. */
  faces: TileFace[];
  shown: number;
  /** The way the card turns to `shown` when it changes. Left out: a tab's way (lib/card-flip tabTurnWay). */
  turnWay?: TurnWay;
  /** A sideways flick on the card: the way the finger went, and whether the line runs right to left. */
  onFlick?: (way: TurnWay, rtl: boolean) => void;
  src?: never;
  alt?: never;
  viewLabel?: never;
}

/** One picture, or the two sides of one document with the side shown. */
export type DocumentTileProps = TileCommon &
  ({ src: string; alt: string; viewLabel: string; faces?: never; shown?: never; turnWay?: never; onFlick?: never } | TwoSided);

export function DocumentTile(props: DocumentTileProps) {
  const { label, header, onOpen, aspect, corners = 'card', maxHeight, overlay, captionEnd, frameProps, className } = props;
  const faces: TileFace[] = props.faces ?? [{ key: 'picture', src: props.src, alt: props.alt, viewLabel: props.viewLabel }];
  const shown = Math.min(Math.max(0, props.faces ? props.shown : 0), faces.length - 1);
  const reduceMotion = usePrefersReducedMotion();
  const ringBox = useRef<HTMLDivElement>(null);
  const sweepRef = useRef<HTMLSpanElement>(null);
  const [ownAspect, setOwnAspect] = useState<number | null>(null);
  const [box, setBox] = useState<{ w: number; h: number; radius: number } | null>(null);
  const shape = aspect ?? ownAspect ?? 0.75;
  // The face the light passes over: the one shown when the card first appears.
  const [sweepFace] = useState(shown);
  // The card's angle: half a turn on or back each time the side shown changes,
  // the way asked for (set while rendering, so the turn starts on this frame).
  const [card, setCard] = useState({ shown, angle: restingCardAngle(shown) });
  if (card.shown !== shown) {
    const way = props.turnWay ?? tabTurnWay(card.shown, shown);
    setCard({ shown, angle: card.angle + way * 180 });
  }

  // A sideways flick turns the card; a press that moved is not a tap.
  const onFlick = props.faces ? props.onFlick : undefined;
  const press = useRef<{ id: number; x: number; y: number; t: number; moved: boolean } | null>(null);
  const swallowClick = useRef(false);
  const flickHandlers = onFlick
    ? {
        onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          swallowClick.current = false;
          press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false };
        },
        onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
          const p = press.current;
          if (!p || p.id !== e.pointerId || p.moved) return;
          if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > FLICK_SLOP) {
            p.moved = true;
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }
        },
        onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
          const p = press.current;
          press.current = null;
          if (!p || p.id !== e.pointerId || !p.moved) return;
          swallowClick.current = true;
          const way = flickWay(e.clientX - p.x, e.clientY - p.y, e.timeStamp - p.t);
          if (way) onFlick(way, getComputedStyle(e.currentTarget).direction === 'rtl');
        },
        // The page took the touch over to scroll: nothing to do.
        onPointerCancel: () => {
          press.current = null;
        },
      }
    : {};

  // The ring is measured, so its line, gap and parts are the same on screen at
  // any width, and the card's corner is worked out for that width under the
  // workflow's own cap (read from the theme's variable).
  useEffect(() => {
    const el = ringBox.current;
    if (!el) return;
    const measure = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const cap = parseCornerCap(getComputedStyle(el).getPropertyValue('--verification-radius-xl'));
      const radius = tileCornerRadius(Math.max(0, w - TILE_RING_REACH * 2), corners, cap);
      setBox((prev) => (prev && prev.w === w && prev.h === h && prev.radius === radius ? prev : { w, h, radius }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [corners, shape]);

  // The light passes once, when the card first appears (again for a new photo).
  const sweepSrc = faces[sweepFace]?.src;
  useEffect(() => {
    const el = sweepRef.current;
    if (!el || reduceMotion || typeof el.animate !== 'function') return;
    const run = el.animate(
      [
        { transform: 'translateX(-110%)', opacity: 0 },
        { opacity: 1, offset: 0.2 },
        { opacity: 1, offset: 0.8 },
        { transform: 'translateX(110%)', opacity: 0 },
      ],
      { duration: SWEEP_MS, delay: SWEEP_DELAY_MS, easing: SWEEP_EASE, fill: 'both' },
    );
    return () => run.cancel();
  }, [reduceMotion, sweepSrc]);

  // Until measured: a card's corner as shares of its sides, under the cap.
  const borderRadius: CSSProperties['borderRadius'] = box
    ? box.radius
    : `min(${pct(CARD_CORNER)}, ${CAP}) / min(${pct(CARD_CORNER * shape)}, ${CAP})`;
  const ring = box ? tileRing(box.w, box.h, box.radius) : null;

  const two = faces.length === 2;
  const face = faces[shown];

  return (
    <figure className={cn('m-0 flex min-w-0 flex-col gap-2', className)}>
      {header ?? (
        <figcaption className="flex min-h-4 items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
          <span className="truncate">{label}</span>
          {captionEnd}
        </figcaption>
      )}
      <div
        {...frameProps}
        ref={ringBox}
        data-document-tile-ring
        className="relative mx-auto w-full text-foreground/25"
        style={{
          padding: TILE_RING_REACH,
          maxWidth: maxHeight ? `calc(${maxHeight}px * ${shape} + ${TILE_RING_REACH * 2}px)` : undefined,
        }}
      >
        {ring && (
          <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
            <path
              d={ring.d}
              fill="none"
              stroke="currentColor"
              strokeWidth={TILE_RING.line}
              strokeLinecap="round"
              strokeDasharray={ring.dasharray}
              strokeDashoffset={ring.dashoffset}
            />
          </svg>
        )}
        <button
          type="button"
          onClick={() => {
            if (swallowClick.current) {
              swallowClick.current = false;
              return;
            }
            onOpen();
          }}
          {...flickHandlers}
          aria-label={face.viewLabel}
          className={cn(
            'group relative block w-full cursor-zoom-in',
            onFlick && 'select-none',
            'transition-[scale] duration-150 ease-out active:scale-[0.985] motion-reduce:transition-none',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          )}
          // The depth the faces turn in: the capture guide's. Nothing here
          // clips, so a turning face's near edge may pass the card's box as a
          // real card's does.
          style={{
            aspectRatio: String(shape),
            borderRadius,
            perspective: two ? `${CARD_FLIP_PERSPECTIVE}px` : undefined,
            // Up and down still scroll the page; sideways is the card's.
            touchAction: onFlick ? 'pan-y' : undefined,
          }}
        >
          {faces.map((f, i) => (
            <span
              key={f.key}
              data-document-tile-face={f.key}
              data-shown={i === shown || undefined}
              className={cn(
                'absolute inset-0 isolate block overflow-hidden bg-muted',
                // The laminate's hairline and the light along its top edge.
                'shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),inset_0_1px_0_0_rgba(255,255,255,0.12)]',
              )}
              style={{
                borderRadius,
                ...(two ? cardSideStyle(i, card.angle, shown, reduceMotion) : i === shown ? {} : { display: 'none' }),
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={f.src}
                alt={i === shown ? f.alt : ''}
                aria-hidden={i === shown ? undefined : true}
                draggable={false}
                onLoad={(e) => {
                  if (aspect || i !== 0) return;
                  const img = e.currentTarget;
                  setOwnAspect(photoAspect(img.naturalWidth, img.naturalHeight));
                }}
                className="absolute inset-0 h-full w-full select-none object-cover"
              />
              {/* The laminate: a faint light from the top left, always there. */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(120%_80%_at_0%_0%,rgba(255,255,255,0.10),transparent_55%)] mix-blend-screen"
              />
              {/* The light passing once. */}
              {i === sweepFace && (
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                  <span
                    ref={sweepRef}
                    data-document-tile-sweep
                    className="absolute inset-y-0 -left-1/4 w-[150%] bg-[linear-gradient(105deg,transparent_38%,rgba(255,255,255,0.16)_50%,transparent_62%)] opacity-0 mix-blend-screen"
                  />
                </span>
              )}
            </span>
          ))}
        </button>
        {overlay && (
          <div className="pointer-events-none absolute overflow-hidden [&>*]:pointer-events-auto" style={{ inset: TILE_RING_REACH, borderRadius }}>
            {overlay}
          </div>
        )}
      </div>
    </figure>
  );
}
