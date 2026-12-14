'use client';

import { useRef, useState } from 'react';
import { useVerificationContext } from '../../context/VerificationContext';
import { useVerificationConfig } from '../../context/VerificationConfigContext';
import { useText } from '../../i18n';
import { isPdfMime, uploadSizeError } from '../../lib/upload-limits';
import { withGroupUpload, type BusinessDocumentGroup } from '../../lib/business-document-groups';
import type { BusinessDocumentKey } from '../../types/business';
import { BUSINESS_DOC_ACCEPTED_MIMES } from '../BusinessDocumentSlot';
import { readsDocumentPeople } from '../../lib/document-people';
import { journeyUpload } from '../../lib/journey';
import { uploadRefusalText } from '../../lib/upload-refusal';
import { usePhotoCamera } from '../../hooks/usePhotoCamera';
import { usePhotoSave } from '../../hooks/usePhotoSave';
import { useUploadErrorSheet } from '../../components/UploadErrorSheet';
import type { PickedSample } from '../../components/SampleDocumentAction';
import { groupDocumentOf, sampleImageFile } from '../../lib/sample-documents';

/**
 * Uploading and removing a group's document. Each file uploads at once (type
 * 'business_document'); the group then holds that one document, replacing any
 * it had. The applicant never says which document it is: the upload names its
 * group, and the server recognises the document from its text. Until then its
 * `type` is the group's first document. Uploads ride flow state as
 * `[{ type, group, mediaId, fileName, size }]`.
 */
export function useGroupUpload({
  chooseFile,
}: {
  /** The step's own file choice for a group: the sheet's "Choose another file". */
  chooseFile?: (group: BusinessDocumentGroup) => void;
} = {}) {
  const { state, dispatch } = useVerificationContext();
  const config = useVerificationConfig();
  const t = useText();
  const uploads = state.businessApplication.documents;
  /** The group whose file is uploading. */
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // In-memory Files for tap-to-preview, by group (lost on remount; the mediaId is what matters).
  const [files, setFiles] = useState<Record<string, File>>({});
  // "Take a photo" (2026-12-12): the SDK's own camera, for the group whose
  // key it holds. The step draws it (BusinessDocumentsStep).
  const camera = usePhotoCamera<string>();
  // A camera photo is shown at once and saved behind it (lib/photo-save.ts).
  const photo = usePhotoSave();
  // A failed send opens the upload error sheet (components/UploadErrorSheet.tsx).
  const uploadError = useUploadErrorSheet();

  /**
   * [capture]: the SDK's camera took it, or the person picked the file. True
   * once stored. [retry] is how the sheet's Try again sends it again: a
   * camera photo goes back through its save, so its preview reads Saving.
   */
  const upload = async (
    group: BusinessDocumentGroup,
    file: File,
    capture: 'upload' | 'camera' = 'upload',
    retry?: () => void,
    /** A Sandbox sample picked in place of a file: sent by its id, filed as the document it is. */
    sample?: { id: string; type: BusinessDocumentKey },
  ): Promise<boolean> => {
    setError(null);
    // A picked file or a sample replaces a camera photo that did not save.
    if (capture !== 'camera' && photo.pending?.key === group.key) photo.discard();
    if (!BUSINESS_DOC_ACCEPTED_MIMES.includes((file.type.split(';')[0] || '').toLowerCase())) {
      setError(t('business.documents.errorFileType'));
      return false;
    }
    if (uploadSizeError(file.type, file.size)) {
      setError(t(isPdfMime(file.type) ? 'business.documents.errorPdfTooLarge' : 'business.documents.errorImageTooLarge'));
      return false;
    }
    setUploading(group.key);
    try {
      const mediaId = await journeyUpload('business_document', () =>
        config.api.upload(file, 'business_document', sample ? { sampleId: sample.id } : { capture }));
      setFiles((prev) => ({ ...prev, [group.key]: file }));
      const type: BusinessDocumentKey = sample?.type ?? group.types[0]!.key;
      dispatch({
        type: 'SET_BUSINESS_APPLICATION',
        payload: {
          documents: withGroupUpload(group, state.businessApplication.documents, {
            type,
            group: group.key,
            mediaId,
            fileName: file.name,
            size: file.size,
          }),
        },
      });
      readPeople(group, mediaId);
      return true;
    } catch (err) {
      setError(uploadRefusalText(err, 'business.documents.errorUpload', t));
      // The sheet is the signal; the file and its preview stay, so Try again
      // sends the same file without a new pick.
      uploadError.show(err, {
        retry: retry ?? (() => void uploadRef.current(group, file, capture, undefined, sample)),
        chooseAnother: chooseFile ? () => chooseFile(group) : undefined,
      });
      return false;
    } finally {
      setUploading(null);
    }
  };
  // The latest upload, so Try again saves into the step as it is now.
  const uploadRef = useRef(upload);
  uploadRef.current = upload;
  /** A camera photo: shown at once (PendingPhotoCard), uploaded behind it. */
  const savePhoto = (group: BusinessDocumentGroup, file: File) =>
    photo.start(group.key, file, (taken) => uploadRef.current(group, taken, 'camera', photo.retry));
  /** Retake: the camera again. The photo that did not save stays until a new one replaces it. */
  const retakePhoto = (group: BusinessDocumentGroup) => camera.show(group.key);
  /**
   * A Sandbox sample (components/SampleDocumentAction): shown like a picked
   * file, sent by its id, filed as the group's document it is, and read for
   * its people as any upload is.
   */
  const takeSample = (group: BusinessDocumentGroup, { sample, image }: PickedSample) => {
    const type = groupDocumentOf(sample, group.types.map((x) => x.key)) as BusinessDocumentKey | null;
    return uploadRef.current(group, sampleImageFile(image, sample.id), 'upload', undefined, { id: sample.id, type: type ?? group.types[0]!.key });
  };

  /**
   * Read the upload for the people it names, in the background, so the
   * key-people step opens with them. Best-effort: any failure leaves the step
   * as it always was, and the document is checked again at submission.
   */
  const readPeople = (group: BusinessDocumentGroup, mediaId: string) => {
    const sessionId = state.sessionId;
    const country = state.business.country || config.business?.country;
    if (!sessionId || !country || !readsDocumentPeople(config.business, group)) return;
    dispatch({ type: 'DOCUMENT_PEOPLE_READING', payload: { mediaId } });
    const number = state.business.registrationNumber.trim();
    const name = state.business.registrationName.trim();
    config.api
      .businessDocumentPeople({
        sessionId,
        mediaId,
        group: group.key,
        country,
        ...(number ? { registrationNumber: number } : {}),
        ...(name ? { registrationName: name } : {}),
      })
      .then((res) => dispatch({ type: 'DOCUMENT_PEOPLE_READ', payload: { mediaId, people: res.read ? res.people ?? [] : null } }))
      .catch(() => dispatch({ type: 'DOCUMENT_PEOPLE_READ', payload: { mediaId, people: null } }));
  };

  const remove = (group: BusinessDocumentGroup) => {
    if (photo.pending?.key === group.key) photo.discard();
    setError(null);
    dispatch({
      type: 'SET_BUSINESS_APPLICATION',
      payload: { documents: uploads.filter((d) => !group.types.some((x) => x.key === d.type)) },
    });
  };

  return {
    uploads,
    uploading,
    error,
    clearError: () => setError(null),
    files,
    upload,
    remove,
    camera,
    /** The camera photo shown while it saves, or after its save failed. */
    pendingPhoto: photo.pending,
    savePhoto,
    retryPhoto: photo.retry,
    retakePhoto,
    takeSample,
    /** The upload error sheet; the step renders it. */
    uploadErrorSheet: uploadError.sheet,
  };
}
