'use client';

import { useEffect, useState } from 'react';
import { CARD_FLIP_EASE, CARD_FLIP_MS, CARD_FLIP_PERSPECTIVE } from '../../lib/card-flip';
import { specimenSource, type DocumentSpecimenSubject } from './DocumentGhost';

// "Now turn it over": the sample document turning from its front to its back,
// in the place the camera will be. It moves on by itself once the person has
// had the time to turn theirs: there is no button (user, 2026-11-16).

const FLIP_DELAY_MS = 700;

export function TurnOverPrompt({
  message,
  aspect,
  accent,
  subject,
}: {
  message: string;
  aspect: number;
  accent: string;
  subject: DocumentSpecimenSubject;
}) {
  const [turned, setTurned] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setTurned(true), FLIP_DELAY_MS);
    return () => clearTimeout(t);
  }, []);

  const face = (rotate: number) => ({
    transform: `rotateY(${rotate}deg)`,
    backfaceVisibility: 'hidden' as const,
    transition: `transform ${CARD_FLIP_MS}ms ${CARD_FLIP_EASE}`,
  });

  return (
    <div role="status" className="flex flex-col items-center gap-4 animate-fade-in">
      <div
        className="relative w-full max-w-sm"
        style={{ aspectRatio: `${aspect}`, perspective: `${CARD_FLIP_PERSPECTIVE}px` }}
        aria-hidden="true"
      >
        <img
          src={specimenSource(subject, 'front', aspect, accent)}
          alt=""
          className="absolute inset-0 h-full w-full motion-reduce:transition-none"
          style={face(turned ? 180 : 0)}
        />
        <img
          src={specimenSource(subject, 'back', aspect, accent)}
          alt=""
          className="absolute inset-0 h-full w-full motion-reduce:transition-none"
          style={face(turned ? 0 : -180)}
        />
      </div>
      <p className="text-center text-sm font-medium text-foreground">{message}</p>
    </div>
  );
}
