'use client';

import React from 'react';
import { Loader2 } from '../components/icons';
import { Button } from '../components/ui/button';
import { useText } from '../i18n';
import { waitingName } from '../lib/contact-engine-copy';
import { cn } from '../lib/utils';

/**
 * The contact step's main button: Send, Verify code or Send a new code.
 * A used-up code's "Send a new code" waiting on the resend cooldown stays
 * focusable (`aria-disabled`) and is named "{label}, not available yet"
 * ("Send a new code, not available yet" by default): the name holds the
 * visible label (review A4, M5R2-08). This button's visible text has no
 * ticking time, so the name matches what is shown; the Resend link is where
 * the name omits the countdown. No WCAG 2.5.3 conformance is claimed.
 */
export function ContactPrimaryButton({
  label,
  busy,
  canSubmit,
  waiting,
  buttonRef,
}: {
  /** The words on the button, already translated. */
  label: string;
  busy: boolean;
  canSubmit: boolean;
  /** A `resendNew` primary waiting for the cooldown. */
  waiting: boolean;
  buttonRef?: React.Ref<HTMLButtonElement>;
}) {
  const t = useText();
  return (
    <Button
      ref={buttonRef}
      type="submit"
      className={cn('w-full', waiting && 'cursor-default opacity-50')}
      // A used-up code cannot be verified: the button sends a new one.
      disabled={!canSubmit && !waiting}
      aria-disabled={waiting || undefined}
      aria-label={waiting ? waitingName(label, t) : undefined}
    >
      {busy && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
      {label}
    </Button>
  );
}
