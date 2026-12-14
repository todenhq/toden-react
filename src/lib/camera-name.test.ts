import { expect, it } from 'vitest';
import { CAMERA_NAME_MAX_LENGTH, browserCameraName, normaliseCameraName } from './camera-name';
import { describeInMonorepo, sharedVectors } from '../__tests__/monorepo';

// A camera's name leaves the device, never a person's name or a device id
// from it. The same cases run on the server and in the mobile SDKs
// (sdk-flutter/test/camera_name_vectors.json).

const shared = sharedVectors<{ cases: Array<{ raw: unknown; name: string | null }> }>(
  'sdk-flutter/test/camera_name_vectors.json',
  { cases: [] },
);

describeInMonorepo('normaliseCameraName (shared vectors, web mirror)', () => {
  for (const c of shared.cases) {
    it(`reads ${JSON.stringify(c.raw)} as ${JSON.stringify(c.name)}`, () => {
      expect(normaliseCameraName(c.raw)).toBe(c.name);
    });
  }
});

it('never keeps the owner of a phone used as a webcam', () => {
  for (const raw of ["Alex Jordan's iPhone Camera", 'iPhone de Alex Jordan', "Alex Jordan's Pixel 8 Camera"]) {
    expect(normaliseCameraName(raw)).not.toMatch(/Alex|Jordan/);
  }
});

it('keeps at most the longest name allowed', () => {
  expect(normaliseCameraName('x'.repeat(500))).toHaveLength(CAMERA_NAME_MAX_LENGTH);
});

it('reads an Android browser’s numbered label as the mobile SDKs’ words, and any other label as it is', () => {
  expect(browserCameraName('camera2 0, facing back')).toBe('Back camera');
  expect(browserCameraName('camera2 1, facing front')).toBe('Front camera');
  expect(browserCameraName('camera 2, facing back')).toBe('Back camera');
  expect(browserCameraName('Camera 0, Facing back, Orientation 90')).toBe('Back camera');
  expect(browserCameraName('FaceTime HD Camera (Built-in)')).toBe('FaceTime HD Camera');
  expect(browserCameraName('Back Triple Camera')).toBe('Back Triple Camera');
  expect(browserCameraName("Alex Jordan's iPhone Camera")).toBe('iPhone Camera');
  expect(browserCameraName('')).toBeNull();
  expect(browserCameraName(undefined)).toBeNull();
});
