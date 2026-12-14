'use client';

import React, { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../lib/utils';

/**
 * Where a step pins what must never scroll away: the window's footer slot,
 * between the scrolling step body and PoweredBy (components/VerificationModal).
 *
 * "Use a sample document" sat at the end of the step body, under the ready
 * primer's button, so on a phone a tester had to scroll to find it; Flutter
 * has it fixed above "Protected by" (user, 2026-12-12). A step wraps it (and
 * the ready primer its button) in `StepFooter`, which portals into the slot,
 * so it stays in the step's React tree (its state, handlers and contexts) while
 * it is drawn outside the scroll. It goes when the step does.
 *
 * The same three states as the title slot (step-header-slot.ts):
 *   • `undefined`: no window above (a standalone component). Drawn in place.
 *   • `null`: inside the window, before the slot has mounted. Nothing, so it
 *     never flashes in the body for a frame.
 *   • an element: portalled into it.
 */
export const StepFooterSlotContext = createContext<HTMLElement | null | undefined>(undefined);

export type StepFooterPlacement = 'inline' | 'none' | 'slot';

/** Where a StepFooter draws, for the slot it is given. */
export function stepFooterPlacement(slot: HTMLElement | null | undefined): StepFooterPlacement {
  if (slot === undefined) return 'inline';
  return slot === null ? 'none' : 'slot';
}

/**
 * Pins its children above PoweredBy while it is mounted. The slot carries no
 * padding of its own, so a footer that draws nothing (a sample action outside
 * Sandbox) leaves no band behind.
 */
export function StepFooter({ children, className }: { children: React.ReactNode; className?: string }) {
  const slot = useContext(StepFooterSlotContext);
  const placement = stepFooterPlacement(slot);
  if (placement === 'none') return null;
  if (placement === 'inline') return <div className={className}>{children}</div>;
  // The body's own side padding (p-6), so the footer lines up with the step.
  return createPortal(
    <div data-step-footer className={cn('px-6 animate-fade-in', className)}>
      {children}
    </div>,
    slot as HTMLElement,
  );
}
