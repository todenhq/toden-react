'use client';

import { useEffect } from 'react';

// The verification window on a computer is as tall as its step (content
// height, capped at 92vh), so moving to a longer or shorter step made it jump.
// It now glides to its new height (user, 2026-12-12). The window keeps
// `height: auto`: when its size changes, a Web Animation runs from the old
// height to the new one and then lets go, so nothing has to measure the step.
// Not on a phone, in full screen, or with reduced motion: there the window
// fills the screen or the change is instant.

/** How long the window takes to reach its new height. */
export const HEIGHT_GLIDE_MS = 260;
const EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';
/** Smaller changes (a line of hint text settling) are not worth a glide. */
const MIN_CHANGE_PX = 2;
/** The width at which the window stops filling the screen (the dialog's `xl:`). */
const WINDOWED_QUERY = '(min-width: 1280px)';

/** PURE. Whether a change from `from` to `to` should glide. */
export function shouldGlide(from: number | null, to: number): boolean {
  return from !== null && Math.abs(to - from) >= MIN_CHANGE_PX;
}

/** Glides `element`'s height whenever its content-driven height changes, while `enabled`. */
export function useSmoothHeight(element: HTMLElement | null, enabled: boolean): void {
  useEffect(() => {
    if (!element || !enabled || typeof ResizeObserver === 'undefined' || typeof window === 'undefined') return;
    if (typeof element.animate !== 'function') return;
    const windowed = window.matchMedia?.(WINDOWED_QUERY);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');

    let last: number | null = null;
    let running: Animation | null = null;
    let disposed = false;

    const glide = (from: number, to: number) => {
      running = element.animate([{ height: `${from}px` }, { height: `${to}px` }], {
        duration: HEIGHT_GLIDE_MS,
        easing: EASING,
      });
      last = to;
      running.onfinish = running.oncancel = () => {
        running = null;
        if (disposed) return;
        // The step may have changed size again while gliding: carry on from here.
        const now = element.getBoundingClientRect().height;
        if (shouldGlide(last, now)) glide(last!, now);
        else last = now;
      };
    };

    const observer = new ResizeObserver(() => {
      // Mid-glide the size is the animation's own; the end checks again.
      if (running) return;
      const now = element.getBoundingClientRect().height;
      const active = windowed?.matches !== false && reduced?.matches !== true;
      if (active && shouldGlide(last, now)) glide(last!, now);
      else last = now;
    });
    observer.observe(element);
    return () => {
      disposed = true;
      observer.disconnect();
      running?.cancel();
    };
  }, [element, enabled]);
}
