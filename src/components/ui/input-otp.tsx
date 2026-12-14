'use client';

import * as React from 'react';
import { OTPInput, OTPInputContext } from 'input-otp';
import { Minus } from '../icons';
import { cn } from '../../lib/utils';

// shadcn/ui InputOTP — the segmented one-time-code input. Used by the contact-
// verification step as the alternative to the plain text code input.

const InputOTP = React.forwardRef<
  React.ElementRef<typeof OTPInput>,
  React.ComponentPropsWithoutRef<typeof OTPInput>
>(({ className, containerClassName, ...props }, ref) => (
  <OTPInput
    ref={ref}
    containerClassName={cn('flex items-center gap-2 has-[:disabled]:opacity-50', containerClassName)}
    className={cn('disabled:cursor-not-allowed', className)}
    {...props}
  />
));
InputOTP.displayName = 'InputOTP';

const InputOTPGroup = React.forwardRef<React.ElementRef<'div'>, React.ComponentPropsWithoutRef<'div'>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex items-center gap-1.5', className)} {...props} />
  ),
);
InputOTPGroup.displayName = 'InputOTPGroup';

const InputOTPSlot = React.forwardRef<
  React.ElementRef<'div'>,
  React.ComponentPropsWithoutRef<'div'> & {
    index: number;
    /** How long a character arriving in this slot waits before it pops in (a pasted code's cascade). */
    popDelayMs?: number;
    /** The cell's tint after a check: the error colour for a wrong code, the success colour for a right one. */
    tone?: 'error' | 'success' | null;
  }
>(({ index, className, popDelayMs = 0, tone = null, ...props }, ref) => {
  const inputOTPContext = React.useContext(OTPInputContext);
  const slot = inputOTPContext.slots[index];
  const char = slot?.char;
  const hasFakeCaret = slot?.hasFakeCaret;
  const isActive = slot?.isActive;
  // A deleted character fades out instead of vanishing: the last one is kept until its fade ends.
  const [leaving, setLeaving] = React.useState<string | null>(null);
  const shown = React.useRef<string | null | undefined>(char);
  React.useEffect(() => {
    if (shown.current && !char) setLeaving(shown.current);
    else if (char) setLeaving(null);
    shown.current = char;
  }, [char]);

  return (
    <div
      ref={ref}
      data-otp-tone={tone ?? undefined}
      data-active={isActive ? 'true' : undefined}
      className={cn(
        // otp-cell (globals.css): the focused cell lifts a touch, smoothly.
        'otp-cell',
        // Colours, borders and the ring move smoothly from cell to cell; the
        // characters animate only transform and opacity (globals.css .otp-char-*).
        'relative flex h-12 w-11 items-center justify-center rounded-xl border border-input bg-background text-lg font-semibold shadow-sm',
        // Filled: a firmer edge. Focused: the primary edge and the field's ring, the box unchanged.
        char && !tone && 'border-foreground/30',
        isActive && 'z-10 border-primary ring-2 ring-ring/30',
        tone === 'error' && 'border-destructive text-destructive',
        tone === 'success' && 'border-[var(--verification-success,#0DA211)] text-[var(--verification-success,#0DA211)]',
        className,
      )}
      {...props}
    >
      {char ? (
        <span key={`in-${char}`} className="otp-char-in" style={popDelayMs ? { animationDelay: `${popDelayMs}ms` } : undefined}>
          {char}
        </span>
      ) : leaving ? (
        <span aria-hidden key="out" className="otp-char-out" onAnimationEnd={() => setLeaving(null)}>
          {leaving}
        </span>
      ) : null}
      {hasFakeCaret && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-5 w-px animate-caret-blink bg-foreground duration-1000" />
        </div>
      )}
    </div>
  );
});
InputOTPSlot.displayName = 'InputOTPSlot';

const InputOTPSeparator = React.forwardRef<React.ElementRef<'div'>, React.ComponentPropsWithoutRef<'div'>>(
  ({ ...props }, ref) => (
    <div ref={ref} role="separator" {...props}>
      <Minus className="h-4 w-4 text-muted-foreground" />
    </div>
  ),
);
InputOTPSeparator.displayName = 'InputOTPSeparator';

export { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator };
