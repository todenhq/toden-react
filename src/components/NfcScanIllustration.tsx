'use client';

import React from 'react';
import { useText } from '../i18n';

/**
 * What the user is being asked to DO: hold the document flat against the back
 * of the phone until the chip is read.
 *
 * The phone is drawn from the FRONT. Mid-scan this is exactly what the user
 * sees — their own screen, with the passport pressed behind it and peeking out
 * past the edge — so the illustration is a first-person preview of the act
 * rather than a diagram of it. (An earlier version showed the phone's back "
 * because that is the side the ID touches"; technically true and experientially
 * wrong — nobody sees the back of their own phone while scanning.) It is also
 * the composition iOS's own "Ready to Scan" sheet trained everyone on: phone
 * upright, document behind, waves between.
 *
 * The two objects are drawn to LIFE scale — a passport is 88×125mm, a phone
 * ~71×147mm, near enough the same object in the hand. Getting that ratio wrong
 * is what made the old drawing invert the instruction into "put your phone on
 * this huge passport".
 *
 * The story is three beats and no more: a document with a CHIP, a phone held
 * over it, a FIELD between them. Everything that didn't serve one of those
 * beats has been cut — the contactless glyph that used to sit on the phone's
 * screen was a second, smaller copy of the field competing for the same
 * glance, and the ICAO mark on the document meant nothing to people who have
 * never consciously noticed it on their own passport. The chip is drawn as
 * the bank-card contact pad instead, the one chip everyone recognises.
 *
 * Exactly ONE element is `primary`: the field. Everything else is neutral
 * theme tokens, so the drawing inherits an org's palette and works in both
 * modes. Single SVG rather than positioned divs so the overlap, the tilts and
 * the fan stay geometrically exact at every width.
 *
 * Simplified and animated on 2026-12-02, as the mobile SDKs: no glow rings
 * behind the arcs, three arcs not four, finer lines, a calmer tilt, and the
 * phone without its buttons and caption bars. The document and the phone come
 * together, the field switches on once they meet, and the phone leans in with
 * each pulse (styles/nfc.css); with reduced motion it all stands still.
 */

/**
 * Where the field originates: on the phone's edge, at antenna height. The real
 * coupling happens BEHIND the phone's centre, but from the front that point is
 * invisible — the edge is where the signal can be seen passing between the two
 * objects, which is the visual language the iOS scan sheet uses too.
 */
const COUPLING = { x: 173, y: 88 } as const;

/** Arc radii, innermost first. Each is one "ripple" of the field. */
const WAVES = [
  { r: 16, opacity: 0.9, delay: '0ms' },
  { r: 28, opacity: 0.65, delay: '150ms' },
  { r: 40, opacity: 0.42, delay: '300ms' },
] as const;

/** Half-angle of the fan, in degrees — wide enough to read as a field. */
const SPREAD = 56;

/**
 * One ripple, opening toward the document.
 *
 * Computed rather than hand-authored so the fan stays concentric when a radius
 * is tuned; four hand-written `A` commands drift the moment one changes. The
 * outermost radius is sized to clear the emblem and title printing on the
 * cover behind — the field should wash OVER the document, not scribble on it.
 */
function wavePath(r: number): string {
  const rad = (SPREAD * Math.PI) / 180;
  const dx = Math.cos(rad) * r;
  const dy = Math.sin(rad) * r;
  const x = COUPLING.x + dx;
  return `M ${x.toFixed(1)} ${(COUPLING.y - dy).toFixed(1)} A ${r} ${r} 0 0 1 ${x.toFixed(1)} ${(COUPLING.y + dy).toFixed(1)}`;
}

export function NfcScanIllustration() {
  const t = useText();
  return (
    <div className="mx-auto w-full max-w-sm">
      <svg
        viewBox="0 0 320 240"
        fill="none"
        className="h-auto w-full"
        role="img"
        aria-label={t('nfc.illustration.label')}
      >
        {/* ── The document, tucked BEHIND the phone ─────────────────────────
            THREE elements and nothing else: a portrait (this document is about
            a PERSON), the chip (the thing being read), and the MRZ (which the
            chip's access keys are derived from). It slides in from the right
            as the screen opens. */}
        <g className="nfc-doc-arrive">
          <g transform="rotate(4 212 112)">
            <rect x="154" y="30" width="114" height="164" rx="12" className="fill-muted stroke-border" strokeWidth="1.5" />

            {/* Portrait, top-right: an outline glyph floating in its frame. */}
            <rect x="224" y="46" width="32" height="42" rx="6" className="fill-foreground/10 stroke-border" strokeWidth="1.5" />
            <g className="stroke-muted-foreground/50" strokeWidth="1.5" strokeLinecap="round" fill="none">
              <circle cx="240" cy="61" r="5.5" />
              <path d="M231.5 77.5a8.5 8.5 0 0 1 17 0" />
            </g>

            {/* The chip: the familiar card contact pad, centred on the card,
                below the fan's lowest reach so the arcs can never touch it.
                Neutral tone: the FIELD owns the accent. */}
            <g className="stroke-muted-foreground/70" strokeWidth="1.5" fill="none">
              <rect x="200.5" y="133" width="21" height="16" rx="3" className="fill-foreground/10" />
              <path d="M200.5 138.3h21M200.5 143.7h21M211 138.3v5.4" />
            </g>

            {/* The MRZ, low on the card, running edge to edge behind the
                phone. Border tone: background texture, not an icon. */}
            <g className="stroke-border" strokeWidth="2.5" strokeLinecap="round" fill="none">
              <path d="M170 178h84" strokeDasharray="6 4" />
            </g>
          </g>
        </g>

        {/* ── The phone, in front, screen toward us, pressed in close ───────
            Comes in from the left to meet the document, then leans in with
            each pulse of the field, as a phone held to a chip does. One opaque
            body, so the card never ghosts through the glass; the island and
            the home indicator are what say "the front of a phone". */}
        <g className="nfc-phone-arrive">
          <g className="nfc-phone-lean">
            <g transform="translate(12 0) rotate(-3 112 126)">
              <rect
                x="60" y="30" width="104" height="192" rx="24"
                className="fill-background stroke-foreground/25" strokeWidth="1.75"
              />
              <rect x="99" y="46" width="26" height="8" rx="4" className="fill-foreground/20" />
              {/* Home indicator: the strongest "this is the front" cue. */}
              <rect x="97" y="205" width="30" height="3.5" rx="1.75" className="fill-foreground/20" />
            </g>
          </g>
        </g>

        {/* ── The field, over both objects, once the two have met ──────────
            A field wraps what it couples, it is not a decal on either one. */}
        <g className="nfc-field-in text-primary">
          <circle cx={COUPLING.x} cy={COUPLING.y} r="4" fill="currentColor" />
          <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" fill="none">
            {WAVES.map((w) => (
              <path
                key={w.r}
                d={wavePath(w.r)}
                strokeOpacity={w.opacity}
                className="animate-nfc-wave"
                style={{ animationDelay: w.delay }}
              />
            ))}
          </g>
        </g>
      </svg>
    </div>
  );
}
