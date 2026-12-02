'use client';

import React from 'react';

/** How long the tick stays before the flow moves on: long enough to register, short enough not to wait on. */
export const CAPTURED_TICK_MS = 600;

/**
 * A side or a step taken: the liveness step's tick, drawn in the frame it was
 * taken in (2026-12-02, as the mobile SDKs). A soft wash of the success colour
 * over the window and a ticked circle that pops in; with reduced motion it
 * fades in instead (styles/camera.css). Fills its positioned parent, so the
 * caller places and rounds it as the frame is.
 */
export function CapturedTick({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden ${className ?? ''}`}
      style={style}
    >
      <div className="captured-tick-wash absolute inset-0 bg-[color-mix(in_srgb,var(--verification-success,#0DA211)_20%,transparent)]" />
      <div className="captured-tick-badge flex h-[72px] w-[72px] items-center justify-center rounded-full bg-[var(--verification-success,#0DA211)]">
        <svg width={36} height={36} viewBox="0 0 24 24" aria-hidden>
          <path d="M5 13l4 4L19 7" fill="none" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
}
