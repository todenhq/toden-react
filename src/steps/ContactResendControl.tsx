'use client';

import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createFocusWatch } from '../lib/focus-handoff';
import { waitingName } from '../lib/contact-engine-copy';
import { countdownLabel } from '../lib/resend-countdown';
import type { EngineView } from '../lib/contact-engine-types';
import { useText } from '../i18n';
import { contactPillClass, PillGlyph } from './ContactParts';

/**
 * The resend control in engine mode: a small bordered pill with the refresh
 * glyph under the code cells (user, 2026-12-13, as React Native). Ready: "Resend
 * code". Waiting (Core's cooldown, a refusal's wait, or a request under way):
 * "Resend code in 0:25", muted and not tappable, but still focusable
 * (`aria-disabled`, never `disabled`) so focus is not dropped when a tap turns
 * it into a countdown. Its accessible name stays one static phrase while it
 * waits, "{label}, not available yet", and the countdown leads with the same
 * label, so an organisation's "Send again" reads "Send again in 0:25" named
 * "Send again, not available yet": a name changing every second would be
 * read out every second. No
 * further code: a note when the field can still take the last one, else nothing.
 * When the button leaves while it holds focus, `onFocusLost` puts focus
 * somewhere useful (lib/focus-handoff.ts).
 */
// `useLayoutEffect` warns when a host renders the step on the server.
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function ContactResendControl({
  view,
  busy,
  onResend,
  onFocusLost,
}: {
  view: EngineView;
  /** Another request of the step is in flight. */
  busy: boolean;
  onResend: () => void;
  /** The button left the screen while it held focus. */
  onFocusLost?: () => void;
}) {
  const t = useText();
  const [watch] = useState(createFocusWatch);
  // After the commit that removed the button, before the browser paints.
  useIsomorphicLayoutEffect(() => {
    if (watch.takeLost()) onFocusLost?.();
  });
  if (view.resend === 'hidden' || view.resend === 'none' || view.resend === 'legacy') {
    return view.resendNoteKey ? <p className="py-1 text-xs text-muted-foreground">{t(view.resendNoteKey)}</p> : null;
  }
  const waiting = busy || view.resend !== 'ready';
  // A used-up code's primary button IS the resend: do not offer it twice.
  if (!waiting && view.primary === 'resendNew') return null;
  const time = countdownLabel(view.resendSeconds);
  // One label for the words and the name, so the name holds the visible label, not the ticking time (accepted deviation from a strict WCAG 2.5.3 reading, round 5 F3).
  const label = t('contact.code.resend');
  return (
    <button
      ref={watch.ref}
      type="button"
      className={contactPillClass(waiting)}
      aria-disabled={waiting || undefined}
      aria-label={waiting ? waitingName(label, t) : undefined}
      onClick={() => {
        if (!waiting) onResend();
      }}
    >
      <PillGlyph glyph="refresh" />
      {time ? <BoldTime text={t('contact.delivery.resendIn', { label, time })} time={time} /> : label}
    </button>
  );
}

/** "Resend code in **0:25**": the ticking time in bold, the words around it as they are (user, 2026-12-13). */
function BoldTime({ text, time }: { text: string; time: string }) {
  const at = text.lastIndexOf(time);
  if (at < 0) return <>{text}</>;
  return (
    <span>
      {text.slice(0, at)}
      <strong className="font-bold tabular-nums">{time}</strong>
      {text.slice(at + time.length)}
    </span>
  );
}
