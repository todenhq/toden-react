'use client';

import React from 'react';
import { Button } from '../components/ui/button';
import { Building2, Loader2, ScanFace, ShieldCheck, Timer } from '../components/icons';
import type { BiometricConsentCopy } from '../lib/biometric-consent';

/** One glyph per paragraph: what is collected, why, who sees it, how long it is kept. */
const PARAGRAPH_ICONS = [ScanFace, ShieldCheck, Building2, Timer] as const;

/**
 * The biometric consent screen, before the flow's first face capture when the
 * server says this session must ask (steps/BiometricConsentGate.tsx). Laid out
 * as the chip intro is (components/NfcIntro.tsx) and as the mobile SDKs draw
 * it: the face in two soft rings, the title, the text as one soft grouped
 * card, then the policy link and ONE button. No checkbox and no decline:
 * agreeing is the only action, and the flow's own close is the way out.
 */
export function BiometricConsentScreen({
  copy,
  policyUrl,
  sending,
  errorMessage,
  onAgree,
}: {
  copy: BiometricConsentCopy;
  policyUrl: string | null;
  sending: boolean;
  /** A failed agreement, retryable with the same button. */
  errorMessage: string | null;
  onAgree: () => void;
}) {
  return (
    <div className="space-y-6 animate-slide-up">
      <div className="animate-fade-in">
        <div className="mt-4 flex h-[76px] w-[76px] items-center justify-center rounded-full bg-primary/[0.08]">
          <div className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-primary/[0.18]">
            <ScanFace className="h-[26px] w-[26px] text-primary" aria-hidden />
          </div>
        </div>
        <h3 className="mt-4 font-heading text-2xl font-semibold text-foreground">{copy.title}</h3>
      </div>

      <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-surface-soft">
        {copy.paragraphs.map((paragraph, i) => {
          const Icon = PARAGRAPH_ICONS[i] ?? ShieldCheck;
          return (
            <li key={i} className="flex items-center gap-4 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/[0.14]">
                <Icon className="h-5 w-5 text-primary" aria-hidden />
              </span>
              <span className="min-w-0 text-base text-foreground">{paragraph}</span>
            </li>
          );
        })}
      </ul>

      <div className="space-y-4">
        {policyUrl ? (
          <a
            href={policyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block text-base font-semibold text-primary underline-offset-4 hover:underline"
          >
            {copy.policyLink}
          </a>
        ) : null}
        {errorMessage ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
        ) : null}
        <Button onClick={onAgree} disabled={sending} aria-busy={sending} className="h-12 w-full rounded-xl text-base font-medium">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
          {copy.agree}
        </Button>
      </div>
    </div>
  );
}
