// The document scanner, redesigned (2026-12-02, as the React Native SDK's):
// "mature, simpler, accessible". One calm frame told by shape and motion,
// never by colour alone; the dwell drawn round the frame; one pill for the
// document and its side; the camera's own white shutter; a tick per side
// taken; and the ready screen's picture read the same way.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEXTS } from '../../i18n/catalogue';

import { cornerBreath, dwellAnimation, roundedRectPath, roundedRectPerimeter } from './guide-outline';
import { holdLine, scanLoopSeconds, traceBeats } from '../../lib/document-scan-timeline';
import { InlineOverlay } from './InlineOverlay';

const src = join(new URL('.', import.meta.url).pathname, '..', '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');
const painter = read('components/viewfinder/scan-painter.ts');
const overlay = read('components/viewfinder/DocumentScanOverlay.tsx');
const bar = read('components/viewfinder/ImmersiveBottomBar.tsx');
const controls = read('components/viewfinder/ImmersiveControls.tsx');
const immersive = read('components/viewfinder/ImmersiveOverlay.tsx');
const step = read('steps/DocumentCaptureStep.tsx');

describe('the frame', () => {
  it('never turns green or amber, and sweeps no line: its states are shape and motion', () => {
    expect(painter).not.toMatch(/successColor|warningColor|accent|sweep/i);
    expect(overlay).not.toMatch(/successColor|warningColor|primaryColor/);
    expect(painter).toMatch(/const WHITE = '#FFFFFF';/);
  });

  it('dims the surround calmly, and a little more once the document is held', () => {
    expect(painter).toMatch(/SCAN_SCRIM = \{ open: 0\.5, locked: 0\.62 \}/);
  });

  it('draws the dwell as a line round the frame, from top centre', () => {
    expect(roundedRectPerimeter(100, 60, 0)).toBe(320);
    expect(roundedRectPerimeter(100, 60, 10)).toBeCloseTo(320 - 80 + 20 * Math.PI);
    expect(roundedRectPath(0, 0, 100, 60, 10).startsWith('M50,0')).toBe(true);
    expect(immersive).toMatch(/showProgress=\{false\}/);
    expect(read('components/viewfinder/InlineOverlay.tsx')).toMatch(/showProgress=\{false\}/);
  });

  it('breathes only while searching, and not at all with reduced motion', () => {
    expect(overlay).toMatch(/s\.framing === 'none' && !reduceMotion \? cornerBreath\(now - startedAt\) : 1/);
    expect(cornerBreath(0)).toBeCloseTo(1);
    expect(cornerBreath(900)).toBeCloseTo(0.45);
    expect(cornerBreath(1800)).toBeCloseTo(1);
  });
});

// The line glides between the gate's reports instead of jumping at each one.
describe('the dwell line between reports', () => {
  it('runs on to the end at the rate the reports show', () => {
    // 0.2 to 0.4 in 300 ms: the remaining 0.6 takes 900 ms.
    expect(dwellAnimation({ progress: 0.2, at: 1000 }, { progress: 0.4, at: 1300 })).toEqual({ toValue: 1, duration: 900 });
  });

  it('eases to the first report, before there is a rate to go by', () => {
    expect(dwellAnimation(null, { progress: 0.15, at: 1000 })).toEqual({ toValue: 0.15, duration: 220 });
  });

  it('closes at once on capture, and draws back quickly when the document is lost', () => {
    expect(dwellAnimation({ progress: 0.8, at: 1000 }, { progress: 1, at: 1100 })).toEqual({ toValue: 1, duration: 140 });
    expect(dwellAnimation({ progress: 0.6, at: 1000 }, { progress: 0, at: 1100 })).toEqual({ toValue: 0, duration: 180 });
  });

  it('keeps a sane pace when reports are odd', () => {
    expect(dwellAnimation({ progress: 0.5, at: 1000 }, { progress: 0.5001, at: 3000 }).duration).toBe(4000);
    expect(dwellAnimation({ progress: 0.1, at: 1000 }, { progress: 0.99, at: 1001 }).duration).toBe(120);
  });

  it('is what the frame draws', () => {
    expect(overlay).toMatch(/dwellAnimation\(lastReport\.current, report\)/);
  });
});

describe('the instruction', () => {
  it('shows an icon only where it adds meaning, the warning amber with words that say why', () => {
    expect(bar).toMatch(/neutral: null,\s*action: null,/);
    expect(bar).toMatch(/tone === 'warning' \? WARNING_COLOUR : IMMERSIVE_GLASS\.text/);
  });
});

describe('the top bar', () => {
  it('says the document and its side in one pill, read as one heading', () => {
    expect(controls).not.toMatch(/function SideBadge/);
    expect(controls).not.toMatch(/uppercase/);
    expect(controls).toMatch(/role="heading"/);
    expect(controls).toMatch(/`· \$\{sideWord\}`/);
  });

  it('names the side only for a document with a back', () => {
    expect(immersive).toMatch(/side=\{twoSided === false \? undefined : side\}/);
    expect(step).toMatch(/twoSided=\{isTwoSided\}/);
    const html = (twoSided: boolean) =>
      renderToStaticMarkup(
        createElement(InlineOverlay, {
          side: 'front',
          twoSided,
          documentLabel: 'Passport',
          specimen: { idType: 'passport', title: 'Passport', country: 'Nigeria', side: 'front' },
          showSpecimen: false,
          guideAspect: 1.42,
          framing: 'none',
          progress: 0,
          hint: 'Hold your passport in the frame',
          hintTone: 'neutral',
          busy: false,
          onCapture: () => undefined,
          primaryColor: '#5645F5',
        }),
      );
    expect(html(true)).toContain('· Front');
    expect(html(false)).not.toContain('Front');
  });
});

describe('the shutter', () => {
  it('is a solid white disc when it can fire and hollow glass while held back, with its reason in the label', () => {
    expect(bar).toMatch(/const solid = busy \|\| !blocked;/);
    expect(bar).toMatch(/backgroundColor: solid \? '#FFFFFF' : IMMERSIVE_GLASS\.fill/);
    expect(bar).toMatch(/aria-label=\{blocked \? t\('uploadDocument\.cameraBar\.captureBlocked', \{ label: name, reason: blockedReason \}\) : name\}/);
    expect(DEFAULT_TEXTS['uploadDocument.cameraBar.captureBlocked']).toBe('{label}. {reason}');
    expect(bar).not.toMatch(/SHUTTER_IDLE_COLOUR/);
  });
});

// A side taken shows a tick in the frame, as the liveness step does after each
// step, before the flow moves on.
describe('the captured tick', () => {
  const tick = read('components/viewfinder/CapturedTick.tsx');

  it('is the liveness tick, drawn on the guide', () => {
    expect(tick).toMatch(/M5 13l4 4L19 7/);
    expect(overlay).toMatch(/captured && box \? documentGuideRect\(box, aspect, band\) : null/);
    expect(overlay).toMatch(/<CapturedTick \/>/);
  });

  it('holds the hand-over for a moment and says which side was taken', () => {
    expect(step).toMatch(/afterCapturedTick\(\(\) => storeCapture\(compressed, "camera"\)\)/);
    expect(step).toMatch(/\}, CAPTURED_TICK_MS\);/);
    expect(step).toMatch(/captured === "back" \? "uploadDocument\.captured\.back" : "uploadDocument\.captured\.front"/);
    expect([DEFAULT_TEXTS['uploadDocument.captured.back'], DEFAULT_TEXTS['uploadDocument.captured.front']]).toEqual([
      'Back captured',
      'Front captured',
    ]);
  });

  it('holds auto-capture and the shutter while it shows, and drops the photo if the side is left', () => {
    expect(step).toMatch(/enabled: cameraActive && camera\.isReady && !captureZoom && !captured,/);
    expect(step.match(/busy=\{isCompressing \|\| holdingShutter \|\| !!captured\}/g)).toHaveLength(2);
    expect(step).toMatch(/window\.clearTimeout\(capturedTimerRef\.current\)[\s\S]*?\[phase\],/);
  });
});

// A second look (2026-12-02): the sample washed the window milky.
describe('the sample in the frame', () => {
  const ghost = read('components/viewfinder/DocumentGhost.tsx');

  it('is drawn lighter and for less time, so the document behind it shows', () => {
    expect(ghost).toMatch(/const GHOST_OPACITY = 0\.38;/);
    expect(ghost).toMatch(/export const DOCUMENT_GHOST_MS = 3500;/);
  });
});

// The ready screen's picture is read as the camera reads it now.
describe('the ready picture', () => {
  const preview = read('steps/DocumentScanPreview.tsx');

  it('has no band of light, no rim and no shadow round the sample', () => {
    expect(preview).not.toMatch(/scanRef|linear-gradient\(to bottom/);
    expect(preview).not.toMatch(/bg-white shadow|shadow-lg/);
    expect(preview).toMatch(/const inkInset = Math\.ceil\(docWidth \* 0\.008\);/);
  });

  it('draws the hold line 9px outside the document, in the text colour', () => {
    expect(preview).toMatch(/const LINE_GAP = 9;/);
    expect(preview).toMatch(/text-foreground/);
    expect(preview).toMatch(/stroke="currentColor"/);
  });

  it('runs the line round as each side is read, holds it closed with the tick, then lets it go', () => {
    expect(traceBeats(true)).toMatchObject({ sides: 2, draw: 1.6, hold: 0.8 });
    expect(traceBeats(false).gap).toBeCloseTo(scanLoopSeconds(false) - 2.4);
    expect(holdLine(false, 0)).toEqual({ trace: 0, opacity: 0 });
    expect(holdLine(false, 0.8).trace).toBeCloseTo(0.5);
    expect(holdLine(false, 2)).toEqual({ trace: 1, opacity: 1 });
    expect(holdLine(false, 2.5).opacity).toBeCloseTo(0.5);
    expect(holdLine(false, 2.8)).toEqual({ trace: 0, opacity: 0 });
    // The back of a two-sided document is traced the same way.
    expect(holdLine(true, 3.4 + 2)).toEqual({ trace: 1, opacity: 1 });
  });
});
