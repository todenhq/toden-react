'use client';

import React from 'react';

/**
 * The moment a code is accepted (user request 2026-12-13): a success-coloured
 * ring settles in and its tick draws itself (globals.css
 * .contact-verified-ring / .contact-verified-tick, 380ms), over a short line,
 * "Number confirmed" or "Email confirmed". The line is a polite status, so
 * screen readers hear it once. The step moves on by itself after a beat
 * (useContactChallenge, VERIFIED_BEAT_MS). Reduced motion shows the finished
 * check at once.
 */
export function ContactVerified({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-4 text-center">
      <svg
        aria-hidden
        viewBox="0 0 56 56"
        className="contact-verified-ring h-14 w-14"
        style={{ color: 'var(--verification-success,#0DA211)' }}
      >
        <circle cx="28" cy="28" r="28" fill="currentColor" opacity="0.14" />
        <circle cx="28" cy="28" r="20" fill="currentColor" />
        <path
          d="M19 28.5l6 6L37.5 22"
          pathLength={100}
          fill="none"
          stroke="#fff"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="contact-verified-tick"
        />
      </svg>
      <p role="status" className="text-base font-semibold text-foreground">
        {label}
      </p>
    </div>
  );
}
