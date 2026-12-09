// node:fs / node:path are declared in __tests__/node-builtins.d.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEXTS } from '../i18n/catalogue';

// The chip step, redesigned with the mobile SDKs (2026-12-02): the read is one
// ring that fills, the success screen leads with the ringed chip mark and
// shows the details as the chip intro's grouped card, and the illustration is
// simplified and animated.
const SRC = join(new URL('..', import.meta.url).pathname);
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

describe('the chip read ring', () => {
  const ring = read('components/NfcReadRing.tsx');

  it('is a progress bar to a screen reader, its step said as it starts', () => {
    expect(ring).toMatch(/role="progressbar"/);
    expect(ring).toMatch(/aria-valuenow=\{Math\.round\(progress \* 100\)\}/);
    expect(ring).toMatch(/aria-valuetext=\{label\}/);
    expect(ring).toMatch(/aria-live="polite"/);
  });

  it('closes in the success colour with the captured tick in its middle', () => {
    expect(ring).toMatch(/done \? 'var\(--verification-success,#0DA211\)' : 'var\(--primary\)'/);
    expect(ring).toContain('captured-tick-badge');
  });

  it('takes over from the illustration once the chip is found, with no checklist left', () => {
    const step = read('steps/NfcStep.tsx');
    expect(step).toMatch(/stage === 'waiting' \?[\s\S]*<NfcScanIllustration \/>[\s\S]*<NfcReadRing stage=\{stage\} \/>/);
    expect(step).not.toMatch(/NfcReadProgress/);
  });

  it('shows the tick for a moment before the success screen', () => {
    const step = read('steps/NfcStep.tsx');
    expect(step).toMatch(/setTimeout\(\(\) => setShown\(true\), CAPTURED_TICK_MS\)/);
    expect(step).toMatch(/if \(read\) \{[\s\S]*<NfcSuccessPanel/);
  });
});

describe('the chip success screen', () => {
  const panel = read('components/NfcSuccessPanel.tsx');
  const card = read('components/NfcScannedSummary.tsx');

  it('leads with the chip photo or mark, ringed, and a plain title', () => {
    expect(panel).toMatch(/alt=\{t\('nfc\.success\.photoAlt'\)\}/);
    expect(DEFAULT_TEXTS['nfc.success.photoAlt']).toBe("Photo from the document's chip");
    expect(panel).toMatch(/verification-success,#0DA211\)_40%/);
    expect(panel).toMatch(/<h2[^>]*>\s*\{t\('nfc\.success\.title'\)\}\s*<\/h2>/);
    expect(DEFAULT_TEXTS['nfc.success.title']).toBe('Chip read');
  });

  it('says an incomplete read as an alert and offers a rescan', () => {
    expect(panel).toMatch(/role="alert"/);
    expect(panel).toMatch(/t\('nfc\.success\.scanAgain'\)/);
    expect(DEFAULT_TEXTS['nfc.success.scanAgain']).toBe('Scan again');
  });

  it('keeps Continue at the foot', () => {
    expect(panel).toMatch(/flex-col justify-between/);
  });

  it("shows the details as the chip intro's grouped card, each row one item", () => {
    expect(card).toMatch(/<SheetCard/);
    expect(card).toMatch(/t\('nfc\.summary\.nameOnChip'\)/);
    expect(DEFAULT_TEXTS['nfc.summary.nameOnChip']).toBe('Name on the chip');
    expect(card).toMatch(/aria-label=\{t\('nfc\.summary\.row', \{ label: row\.label, value: row\.value \}\)\}/);
    expect(DEFAULT_TEXTS['nfc.summary.row']).toBe('{label}, {value}');
    expect(card).toMatch(/tabular-nums/);
    expect(card).not.toMatch(/toUpperCase\(\)/);
  });

  it('shows synthetic values in the preview, never real data', () => {
    expect(read('steps/NfcStep.tsx')).toMatch(/firstName: 'Sample', lastName: 'Specimen'/);
  });
});

describe('the chip illustration', () => {
  const art = read('components/NfcScanIllustration.tsx');
  const css = read('styles/nfc.css');

  it('keeps the picture, simplified: no glows, three arcs, a plain phone', () => {
    expect(art).toMatch(/Home indicator/);
    expect(art).not.toMatch(/fillOpacity/);
    expect(art).not.toMatch(/r: 50/);
    expect(art).not.toMatch(/Volume buttons|caption bars where/);
    expect(art).toMatch(/rotate\(4 212 112\)/);
    expect(art).toMatch(/rotate\(-3 112 126\)/);
  });

  it('brings the document and phone together, then leans the phone with the field', () => {
    expect(css).toMatch(/nfc-doc-arrive \{\s*0% \{ opacity: 0; transform: translateX\(28px\); \}/);
    expect(css).toMatch(/nfc-phone-arrive \{\s*0% \{ opacity: 0; transform: translateX\(-28px\); \}/);
    expect(css).toMatch(/45% \{ transform: translateX\(3px\); \}/);
    // Animated on wrappers: a CSS transform would replace an SVG transform attribute.
    expect(art).toMatch(/<g className="nfc-phone-lean">\s*<g transform=/);
  });

  it('stands still with reduced motion, and is described to a screen reader', () => {
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.nfc-phone-lean \{\s*animation: none;/);
    expect(art).toMatch(/aria-label=\{t\('nfc\.illustration\.label'\)\}/);
    expect(DEFAULT_TEXTS['nfc.illustration.label']).toBe('A phone held close to the chip in your document');
  });
});
