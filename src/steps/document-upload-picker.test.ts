import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// "Upload instead" opens the OS picker straight over the camera (user,
// 2026-12-11): no "Opening photo picker…" screen with a spinner. Behind the
// picker stands the camera's box with its last frame held still; a tap on it,
// or the picker's own cancel event, brings the camera back.

const step = readFileSync(new URL('./DocumentCaptureStep.tsx', import.meta.url).pathname, 'utf8');

describe('opening the photo picker from the camera', () => {
  it('shows no screen of its own while the picker is open', () => {
    expect(step).not.toContain('uploadDocument.camera.openingPicker');
  });

  it('holds the camera\'s last frame behind the picker, and a tap on it goes back to the camera', () => {
    expect(step).toMatch(/setPickerFrame\(video && video\.videoWidth > 0 \? grabFrameSnapshot\(video\)/);
    expect(step).toMatch(/data-picker-frame=''/);
    expect(step).toMatch(/onClick=\{cancelUpload\}\s*aria-label=\{t\("uploadDocument\.camera\.backToCamera"\)\}/);
  });

  it('brings the camera straight back when the picker is cancelled', () => {
    expect(step).toMatch(/input\.addEventListener\("cancel", onCancel\)/);
  });
});
