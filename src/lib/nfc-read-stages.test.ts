import { describe, expect, it } from 'vitest';
import { NFC_READ_STEPS, PREVIEW_STEP_MS, PREVIEW_WAIT_MS, nfcRingProgress, nfcStageLabel, previewStageAt } from './nfc-read-stages';

describe('the builder preview of the chip read', () => {
  it('waits for the chip, takes each step once, then holds on read', () => {
    expect(previewStageAt(0)).toBe('waiting');
    expect(previewStageAt(PREVIEW_WAIT_MS)).toBe('authenticating');
    expect(previewStageAt(PREVIEW_WAIT_MS + PREVIEW_STEP_MS)).toBe('readingData');
    expect(previewStageAt(PREVIEW_WAIT_MS + 3 * PREVIEW_STEP_MS)).toBe('readingPhoto');
    expect(previewStageAt(PREVIEW_WAIT_MS + 4 * PREVIEW_STEP_MS)).toBe('readingDetails');
    expect(previewStageAt(PREVIEW_WAIT_MS + 5 * PREVIEW_STEP_MS)).toBe('done');
    expect(previewStageAt(60_000)).toBe('done');
  });
});

// The chip read as one ring that fills as it goes (2026-12-02, as the mobile
// SDKs' nfcRingProgress), in place of a checklist.
describe('the chip read ring', () => {
  it('is empty while waiting, halfway into each step as it runs, and full once read', () => {
    expect(nfcRingProgress('waiting')).toBe(0);
    expect(nfcRingProgress('authenticating')).toBeCloseTo(0.5 / NFC_READ_STEPS.length);
    expect(nfcRingProgress('readingDetails')).toBeCloseTo(4.5 / NFC_READ_STEPS.length);
    expect(nfcRingProgress('done')).toBe(1);
  });

  it("says the step in the mobile SDKs' words, and the tick's once read", () => {
    expect(nfcStageLabel('authenticating')).toBe('Unlocking the chip');
    expect(nfcStageLabel('readingDetails')).toBe('Reading extra details');
    expect(nfcStageLabel('done')).toBe('Chip read');
  });
});
