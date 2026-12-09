import type { IconSvgElement } from '@hugeicons/react';

/**
 * Glyphs Hugeicons does not carry, drawn in the set's own stroke language.
 *
 * Kept to the strict minimum: every other icon comes from the set, and this
 * file exists only where the set has no equivalent at all, or where the
 * pinned version lacks a glyph of the set (copied verbatim, never redrawn).
 */

const STROKE = {
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  strokeWidth: '1.5',
} as const;

/**
 * A LONG left arrow — a full-width shaft with a small head.
 *
 * Hugeicons has no such glyph. Its longest one-way left arrow is
 * `ArrowLeft02Icon`, whose shaft spans 13.5 of the 24-unit viewBox; the rest are
 * shorter, bare chevrons, or arrows into a vertical bar. The SDK's back control
 * drew Lucide's `MoveLeft` before the icon migration, whose shaft is 20 units,
 * so moving to the set visibly shortened it.
 *
 * The geometry is Lucide's, inset to sit on the same optical margins as its
 * Hugeicons siblings (they start at ~3.5 rather than Lucide's 2), and the
 * stroke attributes are copied from the set so weight and joins match exactly.
 */
export const LONG_ARROW_LEFT: IconSvgElement = [
  ['path', { d: 'M20.5 12H3.5', ...STROKE, key: '0' }],
  ['path', { d: 'M8 7.5L3.5 12L8 16.5', ...STROKE, key: '1' }],
];

/**
 * Hugeicons Stroke Rounded `RefreshCwIcon`: two arrows chasing round a
 * circle, the glyph the mobile SDKs draw for Rotate and Retake. It is in the
 * free set from 4.3; this package pins 4.2.3, which lacks it, so its path
 * data is copied here verbatim from `@hugeicons/core-free-icons` 4.3.5
 * (dist/esm/RefreshCwIcon.js), the version the React Native SDK imports.
 * Drop this for the set's own export when the package moves to 4.3.
 */
export const REFRESH_CW: IconSvgElement = [
  [
    'path',
    {
      d: 'M3.04712 13C3.01082 12.6717 2.99219 12.338 2.99219 12C2.99219 7.02944 7.02162 3 11.9922 3C14.8195 3 17.3422 4.30367 18.9922 6.34267M20.9373 11C20.9736 11.3283 20.9922 11.662 20.9922 12C20.9922 16.9706 16.9628 21 11.9922 21C9.16492 21 6.64214 19.6963 4.99219 17.6573',
      ...STROKE,
      key: '0',
    },
  ],
  [
    'path',
    {
      d: 'M15.9922 7H16.9922C18.4064 7 19.1135 7 19.5528 6.56066C19.9922 6.12132 19.9922 5.41421 19.9922 4V3',
      ...STROKE,
      key: '1',
    },
  ],
  [
    'path',
    {
      d: 'M7.99219 17H6.99219C5.57797 17 4.87087 17 4.43153 17.4393C3.99219 17.8787 3.99219 18.5858 3.99219 20V21',
      ...STROKE,
      key: '2',
    },
  ],
];
