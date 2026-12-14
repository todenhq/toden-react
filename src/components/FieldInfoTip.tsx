'use client';

// A small info icon after a field's label, with a tooltip that explains the
// field. Shown while the icon is hovered or focused (keyboard reachable), and
// toggled by a tap for touch screens; Escape closes it. The text is always in
// the page and named by the icon's aria-describedby, so a screen reader reads
// it with the button whether or not it is showing. It draws the label row
// (the label passed as children, then the icon) and opens the tip under it.
import { useId, useState, type ReactNode } from 'react';
import { Info } from './icons';

export function FieldInfoTip({
  label,
  text,
  children,
}: {
  /** The icon's own name (the field's label). */
  label: string;
  text: string;
  /** The field's label element. */
  children: ReactNode;
}) {
  const id = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hovered || focused || pinned;
  const close = () => {
    setHovered(false);
    setFocused(false);
    setPinned(false);
  };
  return (
    <div className="relative">
      <div className="flex items-center gap-1.5">
        {children}
        <button
          type="button"
          aria-label={label}
          aria-describedby={id}
          aria-expanded={open}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocus={() => setFocused(true)}
          onBlur={close}
          onClick={() => setPinned((p) => !p)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') close();
          }}
          className="inline-flex shrink-0 items-center rounded-full p-0.5 -my-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Info aria-hidden className="h-4 w-4" />
        </button>
      </div>
      <span
        id={id}
        role="tooltip"
        hidden={!open}
        className="absolute start-0 z-50 mt-1 w-64 max-w-full rounded-lg border border-border bg-popover p-2 text-xs font-normal leading-snug text-popover-foreground shadow-md"
      >
        {text}
      </span>
    </div>
  );
}
