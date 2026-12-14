import { afterEach, describe, expect, it } from 'vitest';
import {
  expectedCameraFrom,
  getIntegrityMetadata,
  inspectCameraStream,
  reportedCamera,
  resetIntegritySignals,
  virtualCameraMarker,
} from './integrity-signals';
import { uploadCamera } from './capture-cameras';

// The camera block sent at submit (deviceMetadata.integrity.camera): the
// camera USED for the face check, the one EXPECTED (the device's own), and a
// virtual camera that, once seen, is never hidden by a later clean one.

/** A stream whose one video track reports this label. */
function streamWith(label: string): MediaStream {
  const track = { label, getCapabilities: () => ({ deviceId: 'x', width: {} }), getSettings: () => ({ frameRate: 30 }) };
  return { getVideoTracks: () => [track] } as unknown as MediaStream;
}

describe('virtualCameraMarker', () => {
  it('reads the software a raw label names', () => {
    expect(virtualCameraMarker('OBS Virtual Camera')).toBe('obs');
    expect(virtualCameraMarker('ManyCam Virtual Webcam')).toBe('virtual');
    expect(virtualCameraMarker('FaceTime HD Camera')).toBeNull();
    expect(virtualCameraMarker(undefined)).toBeNull();
  });
});

describe('expectedCameraFrom', () => {
  it('is the first camera opened that is not virtual, normalised', () => {
    expect(expectedCameraFrom(['OBS Virtual Camera', 'FaceTime HD Camera (05ac:8514)'])).toBe('FaceTime HD Camera');
  });

  it('falls back to the browser’s list when every camera opened was virtual', () => {
    expect(expectedCameraFrom(['OBS Virtual Camera'], ['OBS Virtual Camera', "Alex Jordan's MacBook Pro Camera"])).toBe('MacBook Pro Camera');
  });

  it('is null when no camera is known to be real', () => {
    expect(expectedCameraFrom(['OBS Virtual Camera'], ['', 'Snap Camera'])).toBeNull();
  });
});

describe('reportedCamera', () => {
  const clean = { suspect: false, signals: [], label: 'FaceTime HD Camera' };
  const face = { suspect: false, signals: [], label: 'Logitech BRIO' };
  const virtual = { suspect: true, signals: ['virtual_camera_label:obs'], label: 'OBS Virtual Camera' };

  it('reports a virtual camera over every other', () => {
    expect(reportedCamera({ suspect: virtual, face, last: clean })).toBe(virtual);
  });

  it('reports the face check’s camera, else the last opened', () => {
    expect(reportedCamera({ suspect: null, face, last: clean })).toBe(face);
    expect(reportedCamera({ suspect: null, face: null, last: clean })).toBe(clean);
    expect(reportedCamera({ suspect: null, face: null, last: null })).toBeNull();
  });
});

describe('inspectCameraStream', () => {
  afterEach(() => resetIntegritySignals());

  it('names the face camera as used and the first real camera as expected', () => {
    inspectCameraStream(streamWith('FaceTime HD Camera (05ac:8514)'), 'document');
    inspectCameraStream(streamWith('OBS Virtual Camera'), 'face');
    inspectCameraStream(streamWith('FaceTime HD Camera (05ac:8514)'), 'document');
    expect(getIntegrityMetadata()?.camera).toEqual({
      suspect: true,
      signals: ['virtual_camera_label:obs'],
      label: 'OBS Virtual Camera',
      expected: 'FaceTime HD Camera',
    });
  });

  it('never sends a person’s name from a label', () => {
    inspectCameraStream(streamWith("Alex Jordan's iPhone Camera"), 'face');
    const camera = getIntegrityMetadata()?.camera;
    expect(camera).toMatchObject({ suspect: false, label: 'iPhone Camera', expected: 'iPhone Camera' });
    expect(JSON.stringify(camera)).not.toMatch(/Alex|Jordan/);
    expect(uploadCamera('selfie')).toBe('iPhone Camera');
  });

  it('forgets every camera between sessions', () => {
    inspectCameraStream(streamWith('FaceTime HD Camera'), 'face');
    resetIntegritySignals();
    expect(getIntegrityMetadata()).toBeUndefined();
    expect(uploadCamera('selfie')).toBeUndefined();
  });
});
