// The chip read, stage by stage, as the mobile SDKs narrate it (React Native
// `emrtd/stages.ts`, Flutter `NfcReadStage`). The web SDK never reads a chip;
// these drive the builder preview, so what an org sees is the read its
// applicants watch on their phones. Labels match the mobile SDKs word for word.

export type NfcReadStage =
  | 'waiting'
  | 'authenticating'
  | 'readingData'
  | 'readingSecurity'
  | 'readingPhoto'
  | 'readingDetails'
  | 'done';

/**
 * The read's steps after the chip is found, in order (the mobile SDKs'
 * NFC_RING_STEPS). `waiting` is not one: it is the state before any step
 * starts, shown with the illustration.
 */
export const NFC_READ_STEPS = [
  'authenticating',
  'readingData',
  'readingSecurity',
  'readingPhoto',
  'readingDetails',
] as const;

/** The step in plain words, under the ring. Once read, the tick's words. */
export function nfcStageLabel(stage: NfcReadStage): string {
  switch (stage) {
    case 'waiting':
      return 'Waiting for the chip';
    case 'authenticating':
      return 'Unlocking the chip';
    case 'readingData':
      return 'Reading document details';
    case 'readingSecurity':
      return 'Reading security data';
    case 'readingPhoto':
      return 'Reading photo';
    case 'readingDetails':
      return 'Reading extra details';
    case 'done':
      return 'Chip read';
  }
}

/**
 * PURE. How far round the read's ring a stage is (2026-12-02, as the mobile
 * SDKs' nfcRingProgress): halfway through its own step, so the ring is visibly
 * moving while the step runs, empty while waiting and full once read.
 */
export function nfcRingProgress(stage: NfcReadStage): number {
  if (stage === 'done') return 1;
  const at = (NFC_READ_STEPS as readonly NfcReadStage[]).indexOf(stage);
  if (at < 0) return 0;
  return (at + 0.5) / NFC_READ_STEPS.length;
}

/** How long the preview holds the wait for the chip, then each step. */
export const PREVIEW_WAIT_MS = 2000;
export const PREVIEW_STEP_MS = 900;

/** The preview's stage `elapsed` ms in: the wait, each step once, then done. */
export function previewStageAt(elapsed: number): NfcReadStage {
  if (elapsed < PREVIEW_WAIT_MS) return 'waiting';
  const step = Math.floor((elapsed - PREVIEW_WAIT_MS) / PREVIEW_STEP_MS);
  return NFC_READ_STEPS[step] ?? 'done';
}
