'use client';

import React, { useRef, useState } from 'react';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { useVerificationContext } from '../context/VerificationContext';
import { useText } from '../i18n';
import { PhotoCamera } from '../components/PhotoCamera';
import { usePhotoCamera } from '../hooks/usePhotoCamera';
import { usePhotoSave } from '../hooks/usePhotoSave';
import { PHOTO_COPY, photoFileName } from '../lib/photo-mode';
import { isPdfMime, uploadSizeError } from '../lib/upload-limits';
import type { PoaDocumentType } from '../types/config';
import { journeyUpload } from '../lib/journey';
import { uploadRefusalText } from '../lib/upload-refusal';
import type { UploadCapture } from '../services/api';
import type { PickedSample } from '../components/SampleDocumentAction';
import { sampleImageFile } from '../lib/sample-documents';
import { useUploadErrorSheet } from '../components/UploadErrorSheet';

const ACCEPTED_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

/**
 * The Proof of Address upload, split from the step (200-line rule): the hidden
 * file input, the SDK's own camera for "Take a photo" (components/PhotoCamera,
 * on a desktop as on a phone), the type and size checks, the upload, and the
 * in-memory File the uploaded card previews (lost on remount; the card then
 * degrades cleanly).
 */
export function usePoaUpload(kind: PoaDocumentType) {
  const config = useVerificationConfig();
  const { dispatch } = useVerificationContext();
  const t = useText();
  const fileInput = useRef<HTMLInputElement>(null);
  const camera = usePhotoCamera();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  // A camera photo is shown at once and saved behind it (lib/photo-save.ts).
  const photo = usePhotoSave();
  // A failed send opens the upload error sheet (components/UploadErrorSheet.tsx).
  const uploadError = useUploadErrorSheet();

  /**
   * [capture]: the SDK's camera took it, or the person picked the file. True
   * once stored. [retry] is how the sheet's Try again sends it again: a
   * camera photo goes back through its save, so its preview reads Saving.
   */
  const upload = async (file: File, capture: UploadCapture, sampleId?: string, retry?: () => void): Promise<boolean> => {
    setError(null);
    // A picked file or a sample replaces a camera photo that did not save.
    if (capture !== 'camera') photo.discard();
    if (!ACCEPTED_MIMES.includes((file.type.split(';')[0] || '').toLowerCase())) {
      setError(t('proofOfAddress.error.fileType'));
      return false;
    }
    if (uploadSizeError(file.type, file.size)) {
      setError(t(isPdfMime(file.type) ? 'proofOfAddress.error.pdfTooLarge' : 'proofOfAddress.error.imageTooLarge'));
      return false;
    }
    setUploading(true);
    try {
      const mediaId = await journeyUpload('proof_of_address', () => config.api.upload(file, 'proof_of_address', sampleId ? { sampleId } : { capture }));
      setPickedFile(file);
      dispatch({ type: 'SET_MEDIA_ID', payload: { mediaType: 'proofOfAddress', mediaId } });
      dispatch({ type: 'SET_POA_DOCUMENT', payload: { documentType: kind, fileName: file.name } });
      return true;
    } catch (err) {
      setError(uploadRefusalText(err, 'proofOfAddress.error.uploadFailed', t));
      // The sheet is the signal; the file and its preview stay, so Try again
      // sends the same file without a new pick.
      uploadError.show(err, {
        retry: retry ?? (() => void upload(file, capture, sampleId)),
        chooseAnother: config.proofOfAddress?.capture === 'camera' ? () => camera.show(null) : pickFile,
      });
      return false;
    } finally {
      setUploading(false);
    }
  };

  const onPicked = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) void upload(file, 'upload');
    event.target.value = '';
  };

  const inputs = (
    <>
      <input ref={fileInput} type="file" accept={ACCEPTED_MIMES.join(',')} className="hidden" onChange={onPicked} />
    </>
  );

  const pickFile = () => fileInput.current?.click();
  // The camera's Upload is the step's own file chooser, left out of the camera
  // when the workflow wants a photo taken; it stays the way out when the
  // camera cannot run, as a desktop without one used to get the chooser.
  const cameraView = camera.open ? (
    <PhotoCamera
      title={t('proofOfAddress.title')}
      instruction={t(PHOTO_COPY.fitDocument)}
      fileName={photoFileName(t('proofOfAddress.title'))}
      // Shown at once; the upload runs behind the preview (PendingPhotoCard).
      onPhoto={(file) => photo.start('', file, (taken) => upload(taken, 'camera', undefined, photo.retry))}
      onDismiss={camera.dismiss}
      onUpload={config.proofOfAddress?.capture === 'camera' ? null : pickFile}
      onUploadInstead={pickFile}
    />
  ) : null;

  return {
    inputs,
    /** The camera, while open; the step hides its own content under it. */
    cameraView,
    /** The upload error sheet; the step renders it. */
    uploadErrorSheet: uploadError.sheet,
    cameraOpen: camera.open,
    uploading,
    error,
    pickedFile,
    /** The camera photo shown while it saves, or after its save failed. */
    pendingPhoto: photo.pending,
    retryPhoto: photo.retry,
    // The photo that did not save stays until a new one replaces it, so
    // backing out of the camera keeps it (and its Try again).
    retakePhoto: () => camera.show(null),
    pickFile,
    takePhoto: () => camera.show(null),
    /** A file dropped on the step: picked, not taken. */
    upload: (file: File) => void upload(file, 'upload'),
    /** A Sandbox sample: shown like a picked file, sent by its id (lib/sample-documents.ts). */
    takeSample: ({ sample, image }: PickedSample) => void upload(sampleImageFile(image, sample.id), 'upload', sample.id),
    clear: () => {
      photo.discard();
      setPickedFile(null);
      dispatch({ type: 'CLEAR_POA_DOCUMENT' });
    },
  };
}
