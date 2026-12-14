'use client';

import React from 'react';
import { Smartphone } from './icons';

/** When each ring leaves the phone: three, evenly spaced over the 2.4s loop. */
const RING_DELAYS_MS = [0, 800, 1600] as const;

/**
 * The computer's picture of "the work is happening on your phone"
 * (lib/phone-capture-sheet.ts, view `inUse`): the phone in the hero position,
 * in the brand colour, with rings leaving it and fading as they grow, the way
 * a signal goes out. Calm on purpose: one slow loop, eased out, nothing else
 * moves. Transform and opacity only. With reduced motion nothing moves: one
 * ring only fades in and out.
 *
 * Decorative (`aria-hidden`): the title and line beside it say what is going on.
 */
export function PhoneInUseAnimation() {
  return (
    <div aria-hidden data-phone-in-use="" className="relative flex h-44 w-44 shrink-0 items-center justify-center">
      {RING_DELAYS_MS.map((delay, index) => (
        <span
          key={delay}
          className={
            index === 0
              ? 'absolute inset-0 rounded-full border-2 border-primary/50 bg-primary/[0.06] opacity-0 animate-phone-ripple motion-reduce:animate-phone-glow motion-reduce:opacity-50'
              : 'absolute inset-0 rounded-full border-2 border-primary/50 bg-primary/[0.06] opacity-0 animate-phone-ripple motion-reduce:hidden'
          }
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
      <span className="absolute inset-[30%] rounded-full bg-primary/[0.12]" />
      <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-primary shadow-lg shadow-primary/25">
        <Smartphone className="h-8 w-8 text-primary-foreground" />
      </span>
    </div>
  );
}
