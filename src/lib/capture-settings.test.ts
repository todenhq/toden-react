import { describe, it, expect } from 'vitest';
import { documentCaptureSize, isFrontFacingStream, selfieCaptureSize, belowRequestedSize, sizeFirstConstraints, CAPTURE_FRAMERATE
} from './capture-settings';

/** Minimal stand-in for a MediaStream carrying one video track. */
function streamWith(track: {
  facingMode?: string;
  label?: string;
} | null): MediaStream {
  return {
    getVideoTracks: () => (track === null ? [] : [
      {
        label: track.label ?? '',
        getSettings: () => ({ facingMode: track.facingMode }),
      },
    ]),
  } as unknown as MediaStream;
}

describe('isFrontFacingStream', () => {
  it('mirrors when the track reports a user-facing camera', () => {
    expect(isFrontFacingStream(streamWith({ facingMode: 'user' }))).toBe(true);
  });

  it('does not mirror when the track reports an environment camera', () => {
    expect(isFrontFacingStream(streamWith({ facingMode: 'environment' }))).toBe(
      false,
    );
  });

  it("never mirrors an iPhone used as a computer's camera: it is the phone's back camera, pointed at the document", () => {
    expect(isFrontFacingStream(streamWith({ facingMode: 'environment', label: "Alex's iPhone Camera" }))).toBe(false);
    // Named, it is the back camera even when the browser reports no facing.
    expect(isFrontFacingStream(streamWith({ label: "Alex's iPhone Camera" }))).toBe(false);
    expect(isFrontFacingStream(streamWith({ label: 'iPad Camera' }))).toBe(false);
    expect(isFrontFacingStream(streamWith({ facingMode: 'environment', label: "Alex's iPhone Desk View Camera" }))).toBe(false);
    // A phone's own rear camera keeps its unmirrored preview.
    expect(isFrontFacingStream(streamWith({ facingMode: 'environment', label: 'Back Triple Camera' }))).toBe(false);
  });

  it('mirrors a desktop webcam, which reports no facingMode at all', () => {
    expect(
      isFrontFacingStream(streamWith({ label: 'FaceTime HD Camera' })),
    ).toBe(true);
  });

  it('does not mirror a rear camera that omits facingMode but says so in its label', () => {
    // The regression this guards: treating an absent facingMode as "front"
    // mirrored rear cameras on every browser that omits it.
    expect(
      isFrontFacingStream(streamWith({ label: 'camera2 0, facing back' })),
    ).toBe(false);
    expect(isFrontFacingStream(streamWith({ label: 'Rear Camera' }))).toBe(
      false,
    );
  });

  it('mirrors a front camera whose label merely mentions a word containing "back"', () => {
    // Word-bounded, so "Backlit" is not read as "back".
    expect(isFrontFacingStream(streamWith({ label: 'Backlit Webcam' }))).toBe(
      true,
    );
  });

  it('does not mirror when there is no stream or no video track', () => {
    expect(isFrontFacingStream(null)).toBe(false);
    expect(isFrontFacingStream(streamWith(null))).toBe(false);
  });

  it('survives a track with no label', () => {
    expect(isFrontFacingStream(streamWith({}))).toBe(true);
  });
});

describe('documentCaptureSize', () => {
  const HIGH = { width: 2560, height: 1440 };
  const STANDARD = { width: 1920, height: 1080 };

  it('asks a capable phone for the larger frame, so the card and its barcode have more pixels', () => {
    expect(documentCaptureSize({ hardwareConcurrency: 8, deviceMemory: 8 })).toEqual(HIGH);
    expect(documentCaptureSize({ hardwareConcurrency: 6, deviceMemory: 4 })).toEqual(HIGH);
  });

  it('keeps a small phone at 1080p: it also records the stream, and a larger frame would stutter', () => {
    expect(documentCaptureSize({ hardwareConcurrency: 4, deviceMemory: 8 })).toEqual(STANDARD);
    expect(documentCaptureSize({ hardwareConcurrency: 8, deviceMemory: 2 })).toEqual(STANDARD);
  });

  it('judges a browser that does not report its memory (Safari) on its cores alone', () => {
    expect(documentCaptureSize({ hardwareConcurrency: 6 })).toEqual(HIGH);
    expect(documentCaptureSize({ hardwareConcurrency: 4 })).toEqual(STANDARD);
  });

  it('stays at 1080p when the browser says nothing about the device', () => {
    expect(documentCaptureSize({})).toEqual(STANDARD);
  });
});

describe('selfieCaptureSize (2026-12-01)', () => {
  it('asks a capable computer for 1280x720, where the feed is drawn large', () => {
    expect(selfieCaptureSize({ hardwareConcurrency: 8, deviceMemory: 8 }, 1440)).toEqual({ width: 1280, height: 720 });
  });
  it('keeps a phone, a narrow window or a modest device at 640x480', () => {
    expect(selfieCaptureSize({ hardwareConcurrency: 8, deviceMemory: 8 }, 390)).toEqual({ width: 640, height: 480 });
    expect(selfieCaptureSize({ hardwareConcurrency: 4, deviceMemory: 8 }, 1440)).toEqual({ width: 640, height: 480 });
    expect(selfieCaptureSize({ hardwareConcurrency: 8, deviceMemory: 2 }, 1440)).toEqual({ width: 640, height: 480 });
  });
});

describe('a camera that gave a smaller picture than asked', () => {
  const wide = { width: 1280, height: 720 };

  it('is caught when its long side falls short, the way a frame-rate ceiling makes it', () => {
    expect(belowRequestedSize({ width: 640, height: 480 }, wide)).toBe(true);
    expect(belowRequestedSize({ width: 1280, height: 720 }, wide)).toBe(false);
    // Upright on a phone: width and height arrive swapped.
    expect(belowRequestedSize({ width: 720, height: 1280 }, wide)).toBe(false);
    // Near enough (a camera's own 1200-wide mode) is left alone.
    expect(belowRequestedSize({ width: 1200, height: 676 }, wide)).toBe(false);
  });

  it('is left alone when the browser does not say what it gave', () => {
    expect(belowRequestedSize({}, wide)).toBe(false);
  });

  it('is asked again for the size without the frame-rate ceiling', () => {
    expect(sizeFirstConstraints(wide)).toEqual({
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: CAPTURE_FRAMERATE },
    });
  });
});
