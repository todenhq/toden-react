'use client';

import React, { useRef, useState } from 'react';
import { StepHeader } from '../components/StepHeader';
import { supportingDocumentsIntro } from './supporting-documents-intro';
import { Button } from '../components/ui/button';
import { useVerificationContext } from '../context/VerificationContext';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { BUSINESS_DOC_ACCEPTED_MIMES } from './BusinessDocumentSlot';
import { SupportingDocumentCard } from './SupportingDocumentCard';
import { isPdfMime, uploadSizeError } from '../lib/upload-limits';
import { resolveSupportingDocuments, verifiedIdsFromState } from '../lib/supporting-documents';
import { stepAfterSupportingDocuments } from '../lib/post-capture';
import { stepBeforeSupportingDocuments } from '../lib/supporting-documents-nav';
import { backToStepAction } from '../lib/capture-back';
import { useText } from '../i18n';
import { VerificationApiError, type UploadCapture } from '../services/api';
import { hasSignature, type SignatureDrawing } from '../lib/signature';
import { displayFileName } from '../lib/display-file-name';
import { cn } from '../lib/utils';
import { GroupEdge, TuckedRow } from './business-documents/GroupRow';
import { PhotoCamera } from '../components/PhotoCamera';
import { usePhotoCamera } from '../hooks/usePhotoCamera';
import { usePhotoSave } from '../hooks/usePhotoSave';
import { SavingLabel } from '../components/PendingPhotoCard';
import { pendingFor, photoSaving } from '../lib/photo-save';
import { PHOTO_COPY, photoFileName } from '../lib/photo-mode';
import { journeyUpload } from '../lib/journey';
import { uploadRefusalText } from '../lib/upload-refusal';
import { SampleDocumentAction } from '../components/SampleDocumentAction';
import { StepFooter } from '../components/step-footer-slot';
import { PhoneCaptureOffer } from '../components/PhoneCaptureOffer';
import { sampleImageFile, supportingSampleDocument } from '../lib/sample-documents';
import { useUploadErrorSheet } from '../components/UploadErrorSheet';

/**
 * Supporting-documents step: one upload slot per requested document.
 *
 * These are artefacts the organisation keeps ON FILE — the org names each one
 * and writes the guidance under it — and NOT the identity evidence this
 * verification is decided on. The person has already been verified against the government
 * record by the time they get here, so a document that cannot be read costs
 * them nothing: the server records it and the verification stands.
 *
 * Each card names the values that will be read off that document, because a
 * supporting document is whatever the organisation called it: a slot with a
 * title alone says nothing about what handing it over is FOR.
 *
 * Which documents are asked for depends on the ID they picked, so this step
 * only appears when that resolution produces something (see VerificationModal).
 */
export function SupportingDocumentsStep() {
  const { state, dispatch } = useVerificationContext();
  const config = useVerificationConfig();
  const t = useText();
  const slots = resolveSupportingDocuments(
    config.supportingDocuments,
    verifiedIdsFromState(state, config),
  );

  const goBack = () => dispatch(backToStepAction(stepBeforeSupportingDocuments(config, state), config, state));
  const goNext = () => {
    const next = stepAfterSupportingDocuments(config);
    dispatch(next === 'submitted' ? { type: 'SUBMIT_VERIFICATION' } : { type: 'SET_STEP', payload: next });
  };
  const uploads = state.supportingDocuments;

  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  // In-memory Files for tap-to-preview only; lost on remount, which degrades
  // the row to the plain uploaded state. The mediaId is what matters.
  const [files, setFiles] = useState<Record<string, File | undefined>>({});

  const uploadFor = (key: string) => uploads.find((d) => d.type === key) ?? null;
  const setError = (key: string, message: string | null) =>
    setErrors((prev) => ({ ...prev, [key]: message ?? undefined }));

  // A camera photo is shown at once and saved behind it (lib/photo-save.ts).
  const photo = usePhotoSave();
  // A failed send opens the upload error sheet (components/UploadErrorSheet.tsx).
  const uploadError = useUploadErrorSheet();
  // "Choose another file" from the sheet: the slot it picks for.
  const anotherInput = useRef<HTMLInputElement>(null);
  const anotherTarget = useRef<string | null>(null);
  const chooseAnother = (key: string) => {
    const capture = slots.find((s) => s.key === key)?.capture;
    if (capture === 'camera') return camera.show(key);
    anotherTarget.current = key;
    anotherInput.current?.click();
  };

  /**
   * [capture]: the SDK's camera took it, or the person picked the file. True
   * once stored. [retry] is how the sheet's Try again sends it again: a
   * camera photo goes back through its save, so its preview reads Saving.
   */
  const handlePick = async (key: string, file: File, capture: UploadCapture, sampleId?: string, retry?: () => void): Promise<boolean> => {
    setError(key, null);
    // A picked file or a sample replaces a camera photo that did not save.
    if (capture !== 'camera' && photo.pending?.key === key) photo.discard();
    if (!BUSINESS_DOC_ACCEPTED_MIMES.includes((file.type.split(';')[0] || '').toLowerCase())) {
      setError(key, t('supportingDocuments.error.fileType'));
      return false;
    }
    if (uploadSizeError(file.type, file.size)) {
      const tooLarge = isPdfMime(file.type) ? 'pdfTooLarge' : 'imageTooLarge';
      setError(key, t(`supportingDocuments.error.${tooLarge}`));
      return false;
    }
    setUploadingKey(key);
    try {
      const mediaId = await journeyUpload('supporting_document', () => config.api.upload(file, 'supporting_document', sampleId ? { sampleId } : { capture }));
      setFiles((prev) => ({ ...prev, [key]: file }));
      dispatch({
        type: 'SET_SUPPORTING_DOCUMENTS',
        payload: [...uploads.filter((d) => d.type !== key), { type: key, mediaId, fileName: file.name, method: 'uploaded' }],
      });
      return true;
    } catch (err) {
      setError(key, uploadRefusalText(err, 'supportingDocuments.error.uploadFailed', t));
      // The sheet is the signal; the file and its preview stay, so Try again
      // sends the same file without a new pick.
      uploadError.show(err, {
        retry: retry ?? (() => void pickRef.current(key, file, capture, sampleId)),
        chooseAnother: () => chooseAnother(key),
      });
      return false;
    } finally {
      setUploadingKey(null);
    }
  };
  // The latest handlePick, so Try again saves into the step as it is now.
  const pickRef = useRef(handlePick);
  pickRef.current = handlePick;
  const savePhoto = (key: string, file: File) =>
    photo.start(key, file, (taken) => pickRef.current(key, taken, 'camera', undefined, photo.retry));

  const handleSign = async (key: string, drawing: SignatureDrawing) => {
    setError(key, null);
    if (!hasSignature(drawing)) {
      setError(key, t('supportingDocuments.error.signatureEmpty'));
      return;
    }
    setUploadingKey(key);
    try {
      const mediaId = await config.api.uploadSignature(drawing);
      dispatch({
        type: 'SET_SUPPORTING_DOCUMENTS',
        payload: [...uploads.filter((d) => d.type !== key), { type: key, mediaId, method: 'drawn' }],
      });
    } catch (err) {
      const empty = err instanceof VerificationApiError && err.code === 'signature_empty';
      setError(key, t(empty ? 'supportingDocuments.error.signatureEmpty' : 'supportingDocuments.error.signatureFailed'));
      // A drawing that did not save: Try again sends the same strokes. An
      // empty one stays a line on the pad.
      if (!empty) uploadError.show(err, { retry: () => void signRef.current(key, drawing) });
    } finally {
      setUploadingKey(null);
    }
  };

  // The latest handleSign, so Try again saves into the step as it is now.
  const signRef = useRef(handleSign);
  signRef.current = handleSign;

  const handleRemove = (key: string) => {
    if (photo.pending?.key === key) photo.discard();
    setFiles((prev) => ({ ...prev, [key]: undefined }));
    dispatch({ type: 'SET_SUPPORTING_DOCUMENTS', payload: uploads.filter((d) => d.type !== key) });
  };

  // "Take a photo" for a camera document: the SDK's own camera. It has no
  // Upload, as the workflow wants the document photographed now; when the
  // camera cannot run (denied, or a desktop without one) a photo can still be
  // chosen, as the old camera input fell back to on a desktop.
  const camera = usePhotoCamera<string>();
  const photoInput = useRef<HTMLInputElement>(null);
  const cameraSlot = slots.find((s) => s.key === camera.target) ?? null;

  const requiredComplete = slots.every((slot) => !slot.required || uploadFor(slot.key) !== null);

  // One document at a time, stacked like the business documents: the open
  // one in front, the next tucked behind it above and the previous below.
  // It opens on the first document still to provide.
  const [active, setActive] = useState(() => {
    const first = slots.findIndex((slot) => uploadFor(slot.key) === null);
    return first === -1 ? 0 : first;
  });
  const index = Math.min(active, Math.max(slots.length - 1, 0));
  // Which way the last move went, so the open card arrives from that side.
  const [shown, setShown] = useState(index);
  const [direction, setDirection] = useState<'forward' | 'back' | null>(null);
  if (shown !== index) {
    setDirection(index > shown ? 'forward' : 'back');
    setShown(index);
  }
  const slot = slots[index];
  const nextSlot = slots[index + 1];
  const previousSlot = slots[index - 1];
  const last = index >= slots.length - 1;
  const provided = slot ? uploadFor(slot.key) !== null : true;

  const handleBack = () => (index > 0 ? setActive(index - 1) : goBack());
  const handleContinue = () => (last ? goNext() : setActive(index + 1));

  // What a tucked card says under its title.
  const heldBy = (key: string, label: string) => {
    const upload = uploadFor(key);
    if (!upload) return t('business.documents.skipped');
    if (upload.method === 'drawn') return t('supportingDocuments.signature.saved');
    return displayFileName(upload.fileName ?? label) ?? t('business.documents.uploaded');
  };
  const motion =
    direction === 'forward' ? 'animate-slide-down' : direction === 'back' ? 'animate-slide-up' : undefined;

  return (
    <>
    {camera.open && cameraSlot && (
      <PhotoCamera
        title={cameraSlot.label}
        instruction={t(PHOTO_COPY.fitDocument)}
        fileName={photoFileName(cameraSlot.label)}
        // Shown at once; the upload runs behind the preview (PendingPhotoCard).
        onPhoto={(file) => savePhoto(cameraSlot.key, file)}
        onDismiss={camera.dismiss}
        // A camera document has no Upload, as the workflow wants it
        // photographed now; one that also takes a file (the card's two tiles,
        // 2026-12-12) keeps the camera's Upload, as proof of address does.
        onUpload={cameraSlot.capture === 'camera' ? null : () => photoInput.current?.click()}
        onUploadInstead={() => photoInput.current?.click()}
      />
    )}
    {uploadError.sheet}
    <div className={cn('space-y-6 animate-slide-up', camera.open && 'hidden')}>
      <input
        ref={anotherInput}
        type="file"
        accept={BUSINESS_DOC_ACCEPTED_MIMES.join(',')}
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          const key = anotherTarget.current;
          if (picked && key) void handlePick(key, picked, 'upload');
          e.target.value = '';
        }}
      />
      <input
        ref={photoInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked && camera.target) void handlePick(camera.target, picked, 'upload');
          e.target.value = '';
        }}
      />

      <StepHeader
        title={t('supportingDocuments.title')}
        description={supportingDocumentsIntro(slots, t)}
        onBack={handleBack}
      />

      {slot && (
        <div>
          <p className="sr-only" aria-live="polite">
            {index + 1} / {slots.length}: {slot.label}
          </p>
          <div key={`ahead-${index}`} className={cn(direction && 'animate-fade-in')}>
            {slots[index + 2] && <GroupEdge side="top" />}
            {nextSlot && (
              <TuckedRow
                title={nextSlot.label}
                number={index + 2}
                done={uploadFor(nextSlot.key) !== null}
                detail={
                  nextSlot.description ??
                  t(nextSlot.required ? 'supportingDocuments.card.required' : 'supportingDocuments.card.optional')
                }
              />
            )}
          </div>
          <div key={slot.key} className={cn('relative z-10', motion)}>
            <SupportingDocumentCard
              position={index + 1}
              total={slots.length}
              label={slot.label}
              description={slot.description}
              required={slot.required}
              reads={slot.reads}
              // A restored upload may carry no file name; the mediaId is what says it is there.
              fileName={uploadFor(slot.key) ? (uploadFor(slot.key)?.fileName ?? slot.label) : null}
              capture={slot.capture}
              drawn={uploadFor(slot.key)?.method === 'drawn'}
              onSign={(drawing) => void handleSign(slot.key, drawing)}
              file={files[slot.key] ?? null}
              mediaId={uploadFor(slot.key)?.mediaId ?? null}
              uploading={uploadingKey === slot.key}
              error={errors[slot.key] ?? null}
              onPick={(file) => void handlePick(slot.key, file, 'upload')}
              // Pinned above "Protected by" while this card is the open one
              // and asks for a file (user, 2026-12-12), as Flutter has it.
              sampleAction={
                <StepFooter>
                  <SampleDocumentAction
                    input={{ type: 'supporting_document', document: supportingSampleDocument(slot.key, slot.capture) }}
                    disabled={uploadingKey === slot.key}
                    onPick={([picked]) => {
                      if (picked) void handlePick(slot.key, sampleImageFile(picked.image, picked.sample.id), 'upload', picked.sample.id);
                    }}
                    className='pt-2'
                  />
                </StepFooter>
              }
              onRemove={() => handleRemove(slot.key)}
              onTakePhoto={() => camera.show(slot.key)}
              // Retake is onTakePhoto: the photo that did not save stays until
              // a new one replaces it, so backing out of the camera keeps it.
              pendingPhoto={pendingFor(photo.pending, slot.key)}
              onRetryPhoto={photo.retry}
            />
          </div>
          <div key={`behind-${index}`} className={cn(direction && 'animate-fade-in')}>
            {previousSlot && (
              <TuckedRow
                title={previousSlot.label}
                number={index}
                done={uploadFor(previousSlot.key) !== null}
                detail={heldBy(previousSlot.key, previousSlot.label)}
                onOpen={() => setActive(index - 1)}
              />
            )}
            {slots[index - 2] && <GroupEdge side="bottom" />}
          </div>
        </div>
      )}

      <Button
        onClick={handleContinue}
        // The open document: a required one must be provided first. On the
        // last, every required document must be.
        disabled={(slot?.required && !provided) || (last && !requiredComplete) || uploadingKey !== null || photoSaving(photo.pending)}
        aria-busy={photoSaving(photo.pending) || undefined}
        className="w-full"
      >
        {photoSaving(photo.pending) ? (
          <SavingLabel />
        ) : (
          t(slot && !slot.required && !provided ? 'common.skip' : 'common.continue')
        )}
      </Button>
      {/* Desktop only, while a document is still to come: take them on a
          phone instead (lib/phone-capture.ts), under the action as on the ID step. */}
      {slots.some((s) => uploadFor(s.key) === null) && uploadingKey === null && (
        <PhoneCaptureOffer step='supporting-documents' />
      )}
    </div>
    </>
  );
}
