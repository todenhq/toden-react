'use client';

import React, { createContext, useContext } from 'react';
import { Lock } from '../../components/icons';
import { cn } from '../../lib/utils';
import { useText } from '../../i18n';

// ---------------------------------------------------------------------------
// Surfaces for content over the camera.
//
// The room behind the camera can be any colour, so words never sit on it
// directly: each carries its own surface. The pills are the document camera's
// dark glass; the panel is frosted where the phone can afford it, opaque where
// it cannot (use-blur-budget.ts).
// ---------------------------------------------------------------------------

/** Whether surfaces under this point may blur what is behind them. */
export const SurfaceBlurContext = createContext(true);

function useSurfaceStyle(opacity: number): React.CSSProperties {
  const blurs = useContext(SurfaceBlurContext);
  if (!blurs) return { backgroundColor: 'var(--background)' };
  const filter = 'blur(16px)';
  return {
    // The opacity is on the colour, never the element: an element's own
    // opacity would fade the words with the surface.
    backgroundColor: `color-mix(in srgb, var(--background) ${Math.round(opacity * 100)}%, transparent)`,
    backdropFilter: filter,
    WebkitBackdropFilter: filter,
  };
}

/** A pill for a line of text, on the document camera's dark glass
 *  (IMMERSIVE_GLASS; 2026-12-02, as the mobile SDKs) with white words: the two
 *  cameras' pills read as one set. Flat, as that glass is. One line fills the
 *  ends fully round; a wrapped second line keeps soft corners instead of being
 *  squeezed into a capsule (a pill's own shape, kept off the radius cap). */
export function Pill({ children, className, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...rest}
      className={cn(
        'inline-flex max-w-full items-center rounded-[24px] border border-[rgba(255,255,255,0.14)] bg-[rgba(12,14,22,0.62)] px-[18px] py-2.5 text-white',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A rounded surface for a block of content. */
export function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('w-full rounded-2xl border border-border p-4', className)} style={useSurfaceStyle(0.88)}>
      {children}
    </div>
  );
}

/**
 * The line on the bottom edge: what happens to the picture being taken.
 *
 * Shown while the person is settling in. Once a gesture is asked for it fades
 * out: the front camera is at the top of the phone, and words at the bottom
 * pull the eyes, and then the head, down.
 */
export function Reassurance({ visible = true }: { visible?: boolean }) {
  const t = useText();
  return (
    <div
      aria-hidden={!visible}
      className={cn(
        'transition-opacity duration-200 ease-out motion-reduce:transition-none',
        visible ? 'opacity-100' : 'opacity-0',
      )}
    >
      <Pill className="gap-1.5 text-xs text-[rgba(255,255,255,0.85)]">
        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>{t('presence.camera.secure')}</span>
      </Pill>
    </div>
  );
}

/** How far through the gestures the person is, under the window: what the row
 *  of dots says in the modal, in words. */
export function StepCount({ step, total, visuallyHidden = false }: { step: number; total: number; visuallyHidden?: boolean }) {
  const t = useText();
  // With head directions the line round the window already shows how far
  // along the check is, so the count is for screen readers only (the line is
  // a picture to them) (user, 2026-11-18).
  if (visuallyHidden) return <p className="sr-only">{t('presence.camera.stepCount', { step, total })}</p>;
  return (
    <div className="flex justify-center">
      <Pill className="text-xs font-semibold tabular-nums text-white">
        {t('presence.camera.stepCount', { step, total })}
      </Pill>
    </div>
  );
}
