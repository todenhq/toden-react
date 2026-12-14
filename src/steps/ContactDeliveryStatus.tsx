'use client';

import React, { useEffect, useState } from 'react';
import { CircleAlert, CircleCheck, Info, Loader2, Timer } from '../components/icons';
import { VisuallyHidden } from '../components/VisuallyHidden';
import { statusIcon } from '../lib/contact-engine-copy';
import type { DeliveryStatus } from '../lib/contact-engine-types';
import { useText } from '../i18n';

/**
 * How long the empty status region stands before its first words go in.
 * Screen readers do not speak what a live region already held when it was
 * inserted, and the engine's updates commit synchronously (effects included),
 * so filling it from an effect alone would land in the same frame (review A2).
 */
export const STATUS_REGION_SETTLE_MS = 150;

/**
 * How the code's delivery stands, under the code field (engine mode only):
 * an icon and the words, never colour alone. The line is a polite live region
 * mounted for as long as the panel is, with one line of height reserved from
 * the start so nothing jumps when the first status arrives. It mounts empty
 * and takes its first words a moment later, so they are announced as a change.
 * A new code (`codeEpoch`) empties it and fills it again after the same
 * moment, so a line for a resent code is announced even when the words did
 * not change (review M5R2-03). The happy path has no line (owner, 2026-12-10):
 * only a code Core texted instead, a failure, one that may still arrive, or an
 * expired code; a replay or a poll that changes nothing
 * keeps it as it is. A second, hidden region says once that the code can be
 * resent (or that a new code can be sent), or the note that replaced the
 * resend control (round 4); the ticking countdown is never announced.
 */
export function ContactDeliveryStatus({
  delivery,
  statusKey,
  codeEpoch,
  announcement,
}: {
  delivery: DeliveryStatus | null;
  statusKey: string | null;
  /** Which code the words are about. */
  codeEpoch: number;
  announcement: string;
}) {
  const [shownEpoch, setShownEpoch] = useState<number | null>(null);
  useEffect(() => {
    const id = window.setTimeout(() => setShownEpoch(codeEpoch), STATUS_REGION_SETTLE_MS);
    return () => window.clearTimeout(id);
  }, [codeEpoch]);
  const settled = shownEpoch === codeEpoch;
  return (
    <>
      <div role="status" aria-live="polite" aria-atomic="true" className="flex min-h-5 items-start gap-2 text-sm leading-5 text-foreground">
        {settled && <ContactDeliveryWords delivery={delivery} statusKey={statusKey} />}
      </div>
      <VisuallyHidden>
        <span role="status" aria-live="polite">
          {announcement}
        </span>
      </VisuallyHidden>
    </>
  );
}

/** The icon and the words of one delivery status (nothing without one). */
export function ContactDeliveryWords({ delivery, statusKey }: { delivery: DeliveryStatus | null; statusKey: string | null }) {
  const t = useText();
  if (!statusKey) return null;
  return (
    <>
      <span className="flex h-5 shrink-0 items-center">
        <StatusIcon icon={statusIcon(delivery, statusKey)} />
      </span>
      <span>{t(statusKey)}</span>
    </>
  );
}

function StatusIcon({ icon }: { icon: ReturnType<typeof statusIcon> }) {
  switch (icon) {
    case 'spinner':
      return (
        <>
          <Loader2 className="h-4 w-4 text-muted-foreground motion-safe:animate-spin motion-reduce:hidden" />
          <Timer className="hidden h-4 w-4 text-muted-foreground motion-reduce:block" />
        </>
      );
    case 'check':
      // The SDK's success token, so an org's appearance reaches it (as NfcReadProgress does).
      return <CircleCheck className="h-4 w-4 text-[var(--verification-success,#0DA211)]" />;
    case 'info':
      return <Info className="h-4 w-4 text-muted-foreground" />;
    case 'alert':
      return <CircleAlert className="h-4 w-4 text-destructive" />;
  }
}
