import { beforeEach, describe, expect, it } from 'vitest';
import { noteCameraOpened, resetCaptureCameras, uploadCamera, uploadCameraRole } from './capture-cameras';

// Each camera upload names the camera that took it, by kind of capture; a
// file, a signature or a Sandbox sample never names one.

describe('uploadCameraRole', () => {
  it('names the face camera for the selfie and the liveness recording', () => {
    expect(uploadCameraRole('selfie')).toBe('face');
    expect(uploadCameraRole('liveness_video')).toBe('face');
  });

  it('names the document camera for the scan recordings and the silent frames', () => {
    expect(uploadCameraRole('document_front_video')).toBe('document');
    expect(uploadCameraRole('document_back_video')).toBe('document');
    expect(uploadCameraRole('silent_capture')).toBe('document');
  });

  it.each(['document_front', 'document_back', 'proof_of_address', 'address_photo', 'supporting_document', 'business_document'] as const)(
    'names the document camera for %s only when it was taken with the camera',
    (type) => {
      expect(uploadCameraRole(type, { capture: 'camera' })).toBe('document');
      expect(uploadCameraRole(type, { capture: 'upload' })).toBeNull();
      expect(uploadCameraRole(type)).toBeNull();
    },
  );

  it('never names a camera for a Sandbox sample', () => {
    expect(uploadCameraRole('document_front', { capture: 'camera', sampleId: 'sample_1' })).toBeNull();
  });
});

describe('uploadCamera', () => {
  beforeEach(() => resetCaptureCameras());

  it('names each upload by its own role, whichever camera opened last', () => {
    noteCameraOpened('document', 'Integrated Webcam (0c45:6a06)');
    noteCameraOpened('face', "Alex Jordan's iPhone Camera");
    expect(uploadCamera('document_front', { capture: 'camera' })).toBe('Integrated Webcam');
    expect(uploadCamera('selfie')).toBe('iPhone Camera');
  });

  it('sends nothing for a file, or when no camera of that role opened', () => {
    noteCameraOpened('face', 'FaceTime HD Camera');
    expect(uploadCamera('proof_of_address', { capture: 'upload' })).toBeUndefined();
    expect(uploadCamera('document_front', { capture: 'camera' })).toBeUndefined();
  });

  it('prefers the caller’s own name, normalised', () => {
    noteCameraOpened('face', 'FaceTime HD Camera');
    expect(uploadCamera('selfie', { camera: 'Logitech BRIO (046d:085e)' })).toBe('Logitech BRIO');
  });

  it('keeps a mobile browser’s own camera name, casing and all (iOS Safari)', () => {
    noteCameraOpened('document', 'Back Triple Camera');
    noteCameraOpened('face', 'Front Camera');
    expect(uploadCamera('document_front', { capture: 'camera' })).toBe('Back Triple Camera');
    expect(uploadCamera('liveness_video')).toBe('Front Camera');
  });

  it('names an Android browser’s cameras in the mobile SDKs’ words, as Android names none', () => {
    noteCameraOpened('document', 'camera2 0, facing back');
    noteCameraOpened('face', 'Camera 1, Facing front, Orientation 270');
    expect(uploadCamera('proof_of_address', { capture: 'camera' })).toBe('Back camera');
    expect(uploadCamera('selfie')).toBe('Front camera');
  });

  it('forgets a role whose new camera has no usable name', () => {
    noteCameraOpened('face', 'FaceTime HD Camera');
    noteCameraOpened('face', '');
    expect(uploadCamera('selfie')).toBeUndefined();
  });
});
