'use client';

import React, { useEffect, useState } from 'react';
import { useText } from '../i18n';
import { cn } from '../lib/utils';

/**
 * How long a one-time code has left, ticking once a second and stopping at
 * zero, so a stale challenge reads as expired instead of claiming minutes that
 * already elapsed. `time` is "m:ss" while it runs and null once it has
 * expired; the whole answer is null for an unparseable timestamp, which would
 * otherwise read "NaN:aN".
 */
export function useCodeExpiry(expiresAt: string): { time: string | null } | null {
  const target = new Date(expiresAt).getTime();
  const [remaining, setRemaining] = useState(() => Math.max(0, target - Date.now()));

  useEffect(() => {
    // Re-seed on a resend: the new challenge carries a later expiry.
    setRemaining(Math.max(0, target - Date.now()));
    const id = setInterval(() => {
      const left = Math.max(0, target - Date.now());
      setRemaining(left);
      if (left === 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [target]);

  if (!Number.isFinite(target)) return null;
  if (remaining === 0) return { time: null };
  const totalSeconds = Math.ceil(remaining / 1000);
  return { time: `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}` };
}

/**
 * Live "The code expires in m:ss" ticker for a one-time code (useCodeExpiry).
 * `timeOnly` draws just the time ("4:17", bold, tabular figures), as the
 * Resend pill carries it, and the expired words muted and regular once it
 * has expired; the sentence form draws them as they are. Mirrors
 * the Flutter SDK's ExpiryCountdown.
 */
export function ExpiryCountdown({
  expiresAt,
  className,
  expiredLabel,
  timeOnly = false,
}: {
  /** ISO timestamp from the send response. */
  expiresAt: string;
  className?: string;
  expiredLabel?: string;
  timeOnly?: boolean;
}) {
  const t = useText();
  const expiry = useCodeExpiry(expiresAt);
  if (!expiry) return null;
  if (expiry.time === null) {
    const muted = timeOnly ? 'font-normal text-muted-foreground' : '';
    return <span className={cn(muted, className)}>{expiredLabel ?? t('general.codeExpiry.expired')}</span>;
  }
  if (timeOnly) return <strong className={cn('font-bold tabular-nums', className)}>{expiry.time}</strong>;
  return <span className={className}>{t('general.codeExpiry.countdown', { time: expiry.time })}</span>;
}
