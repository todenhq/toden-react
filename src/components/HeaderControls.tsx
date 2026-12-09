'use client';

import { useRef, useState, type FocusEvent, type PointerEvent, type ReactNode } from 'react';
import { cn } from '../lib/utils';

/**
 * The header's capsule of controls (language, theme, size, close): one soft
 * pill with a single highlight that glides to the button under the pointer
 * (user decision 2026-12-08), rather than each button fading its own
 * background in and out. The highlight fades in where the pointer enters, so
 * it never sweeps in from the far end, and follows keyboard focus too. With
 * reduced motion it moves without gliding.
 *
 * Keyboard focus shows the same highlight with a hairline in the capsule's
 * border colour; the buttons draw no outline of their own.
 *
 * The highlight is the colour of the surface the capsule sits on, so the
 * hovered button reads as a hole cut through the capsule's tint: `muted` in the
 * flow's header, `background` on the phone hand-off screen, where a muted one
 * matched the tint and could not be seen (2026-12-08).
 *
 * Buttons inside draw no hover background of their own (the highlight is it)
 * and sit above it (`relative`).
 */
export function HeaderControls({
  children,
  surface = 'muted',
}: {
  children: ReactNode;
  /** The colour behind the capsule. */
  surface?: 'muted' | 'background';
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<{ x: number; width: number; shown: boolean; glide: boolean; focused: boolean }>({
    x: 0,
    width: 0,
    shown: false,
    glide: false,
    focused: false,
  });

  const markButton = (target: EventTarget | null, focused: boolean) => {
    const button = target instanceof Element ? target.closest('button') : null;
    if (!button || !ref.current?.contains(button) || button.offsetWidth === 0) return;
    setMark((was) => ({ x: button.offsetLeft, width: button.offsetWidth, shown: true, glide: was.shown, focused }));
  };
  const unmark = () => setMark((was) => (was.shown ? { ...was, shown: false, glide: false, focused: false } : was));

  return (
    <div
      ref={ref}
      // Touch has no hover: a tap would leave the highlight stuck on the button.
      onPointerOver={(e: PointerEvent) => e.pointerType === 'mouse' && markButton(e.target, false)}
      onPointerLeave={unmark}
      onFocus={(e: FocusEvent) => e.target instanceof Element && e.target.matches(':focus-visible') && markButton(e.target, true)}
      onBlur={(e: FocusEvent) => !ref.current?.contains(e.relatedTarget as Node | null) && unmark()}
      // Nothing to hold, no capsule (the highlight alone does not count).
      className="relative hidden shrink-0 items-center gap-0.5 rounded-full border border-border bg-foreground/[0.07] p-0.5 has-[>button]:flex"
    >
      <span
        aria-hidden
        data-header-highlight=""
        className={cn(
          'pointer-events-none absolute inset-y-0.5 left-0 rounded-full ease-out motion-reduce:transition-none',
          surface === 'background' ? 'bg-background' : 'bg-muted',
          mark.glide ? 'transition-[transform,width,opacity] duration-200' : 'transition-opacity duration-150',
          mark.shown ? 'opacity-100' : 'opacity-0',
          // Keyboard focus: the highlight plus a hairline in the capsule's own
          // border colour, in place of the browser's outline (2026-12-08).
          mark.focused && 'ring-1 ring-inset ring-border',
        )}
        style={{ width: mark.width, transform: `translateX(${mark.x}px)` }}
      />
      {children}
    </div>
  );
}
