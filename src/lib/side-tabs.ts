// ─── The Front / Back switch (components/SideTabs) ──────────────────────────
//
// Kept pure so the keys and the sliding pill's place are unit-tested.

/** The pill's slide and the labels' colour change, as the mobile SDKs': 280 ms on a strong ease-out. */
export const SIDE_TABS_MS = 280;
export const SIDE_TABS_EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';

/** Room round the pill inside the track. */
export const SIDE_TABS_INSET = 3;

/**
 * The page pill's corner: the workflow's own corner less the inset, so the
 * pill nests in the track; never below square.
 */
export const SIDE_TABS_PILL_RADIUS = `max(0px, calc(var(--verification-radius-xl, 0.75rem) - ${SIDE_TABS_INSET}px))`;

/** The page pill's faint lift. */
export const SIDE_TABS_PILL_SHADOW = '0 1px 3px rgba(0,0,0,0.08)';

/**
 * The tab a key moves to in a tab list of `count` (WAI-ARIA tabs): the arrows
 * step and wrap, Home and End go to the ends. In a right-to-left language the
 * left arrow moves on, as the tabs are laid out. Null for any other key.
 */
export function tabKeyTarget(key: string, index: number, count: number, rtl = false): number | null {
  if (count < 1) return null;
  const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
  const backward = rtl ? 'ArrowRight' : 'ArrowLeft';
  if (key === forward) return (index + 1) % count;
  if (key === backward) return (index - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

/**
 * The pill's move from the first tab to tab `index`, each tab its own width
 * along: to the right, or to the left in a right-to-left language.
 */
export function pillTransform(index: number, rtl = false): string {
  const along = Math.max(0, index) * 100 * (rtl ? -1 : 1);
  return `translateX(${along}%)`;
}
