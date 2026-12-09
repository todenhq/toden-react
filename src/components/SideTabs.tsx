'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { WARNING_COLOUR } from './viewfinder/immersive-glass';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import {
  SIDE_TABS_EASE,
  SIDE_TABS_INSET,
  SIDE_TABS_MS,
  SIDE_TABS_PILL_RADIUS,
  SIDE_TABS_PILL_SHADOW,
  pillTransform,
  tabKeyTarget,
} from '../lib/side-tabs';
import { cn } from '../lib/utils';

// ─── The Front / Back switch ─────────────────────────────────────────────────
//
// One small segmented control for the review's card and the viewer (user,
// 2026-12-09: "a smooth animation between the front/back tab"): the selected
// pill SLIDES to the tab chosen and the labels' colours change with it, on the
// crop screen's curve, rather than jumping. Under reduced motion the pill moves
// at once and only the colours fade.
//
// A tab list (WAI-ARIA tabs, automatic activation): one tab in the Tab order,
// the arrows move and choose (mirrored right to left), Home and End go to the
// ends. A side that needs a new photo carries a small warning dot, and its
// tab is named for a screen reader as "Back, needs a new photo".
//
// Drawn as the mobile SDKs' tab, value for value: on the page the muted
// surface as the track at the workflow's corner, the pill in the background
// colour on a light theme and the border colour on a dark one (so a
// workflow's own border colour tints it), the strong label on it and the
// muted one off it; over the viewer the round dark glass with a white pill
// and black words. Segments 36 high on the page, 44 on the glass.
//
// Geometry and keys: lib/side-tabs.ts.

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export interface SideTab {
  key: string;
  label: string;
  /** This side needs a new photo: a warning dot. */
  attention?: boolean;
  /** The tab's name while it has the dot ("Back, needs a new photo"). */
  attentionLabel?: string;
}

export interface SideTabsProps {
  tabs: SideTab[];
  selected: number;
  onSelect: (index: number) => void;
  /** The tab list's name ("Side of the document"). */
  label: string;
  /** `page`: on the review, in the theme's colours. `glass`: over the viewer's black stage. */
  tone?: 'page' | 'glass';
  /** The panel the tabs show (its id), for aria-controls. */
  panelId?: string;
  /** Each tab's id is this plus its key, so a panel can name the tab that labels it. */
  idPrefix?: string;
  className?: string;
}

export function SideTabs({
  tabs,
  selected,
  onSelect,
  label,
  tone = 'page',
  panelId,
  idPrefix,
  className,
}: SideTabsProps) {
  const reduceMotion = usePrefersReducedMotion();
  const listRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [rtl, setRtl] = useState(false);
  const glass = tone === 'glass';

  // The writing direction the list is laid out in, for the pill and the arrows.
  useIsomorphicLayoutEffect(() => {
    const el = listRef.current;
    if (el) setRtl(getComputedStyle(el).direction === 'rtl');
  }, []);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const next = tabKeyTarget(e.key, selected, tabs.length, rtl);
    if (next === null) return;
    e.preventDefault();
    onSelect(next);
    tabRefs.current[next]?.focus();
  };

  const colourChange = reduceMotion ? 'color 150ms ease' : `color ${SIDE_TABS_MS}ms ${SIDE_TABS_EASE}`;

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      data-side-tabs={tone}
      className={cn(
        'relative isolate grid',
        // The immersive glass (viewfinder/immersive-glass), without its pressed fill:
        // the tabs press, not the list.
        glass ? 'rounded-full border border-[rgba(255,255,255,0.14)] bg-[rgba(12,14,22,0.62)] text-white' : 'rounded-xl bg-muted',
        className,
      )}
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))`, padding: SIDE_TABS_INSET }}
    >
      {/* The pill: one tab wide, sliding under the tab chosen. */}
      <span
        aria-hidden="true"
        data-side-tabs-pill
        className={cn(
          'pointer-events-none absolute -z-10',
          glass ? 'rounded-full bg-white' : 'bg-background dark:bg-border',
        )}
        style={{
          top: SIDE_TABS_INSET,
          bottom: SIDE_TABS_INSET,
          insetInlineStart: SIDE_TABS_INSET,
          width: `calc((100% - ${2 * SIDE_TABS_INSET}px) / ${Math.max(1, tabs.length)})`,
          ...(glass ? null : { borderRadius: SIDE_TABS_PILL_RADIUS, boxShadow: SIDE_TABS_PILL_SHADOW }),
          transform: pillTransform(selected, rtl),
          transition: reduceMotion ? 'none' : `transform ${SIDE_TABS_MS}ms ${SIDE_TABS_EASE}`,
          willChange: 'transform',
        }}
      />
      {tabs.map((tab, i) => {
        const on = i === selected;
        return (
          <button
            key={tab.key}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            id={idPrefix ? `${idPrefix}-${tab.key}` : undefined}
            type="button"
            role="tab"
            aria-selected={on}
            aria-label={tab.attention ? tab.attentionLabel : undefined}
            aria-controls={panelId}
            tabIndex={on ? 0 : -1}
            onClick={() => onSelect(i)}
            className={cn(
              'flex min-w-[88px] items-center justify-center gap-1.5 px-4 text-sm font-semibold',
              glass ? 'h-11 rounded-full' : 'h-9 rounded-lg',
              glass
                ? cn('focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70', on ? 'text-black' : 'text-white')
                : cn(
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    on ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                  ),
            )}
            style={{ transition: colourChange }}
          >
            <span className="truncate">{tab.label}</span>
            {tab.attention && (
              <span
                aria-hidden="true"
                data-side-tabs-attention
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: WARNING_COLOUR }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
