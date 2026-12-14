'use client';

import React, { useRef, useState } from 'react';
import { BUSINESS_DOC_ACCEPTED_MIMES } from './BusinessDocumentSlot';
import { StepHeader } from '../components/StepHeader';
import { Button } from '../components/ui/button';
import { useVerificationContext } from '../context/VerificationContext';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { nextBusinessStep, prevBusinessStep } from '../lib/business-application';
import {
  businessDocumentGroups,
  canLeaveGroup,
  firstOpenGroupIndex,
  groupUpload,
  type BusinessDocumentGroup,
} from '../lib/business-document-groups';
import { useText } from '../i18n';
import { GroupStack } from './business-documents/GroupStack';
import { PhoneCaptureOffer } from '../components/PhoneCaptureOffer';
import { useGroupUpload } from './business-documents/use-group-upload';
import { PhotoCamera } from '../components/PhotoCamera';
import { SavingLabel } from '../components/PendingPhotoCard';
import { photoSaving } from '../lib/photo-save';
import { PHOTO_COPY, photoFileName } from '../lib/photo-mode';
import { cn } from '../lib/utils';

/**
 * Business-documents step, one GROUP at a time: the documents an organisation
 * ticks in one group are alternatives, so the applicant uploads one per group
 * and never says which it is (the server recognises it). The groups are a
 * vertical stack: the previous group above (press it to change it), the open
 * group's card, then the next group below. Continue moves the stack on, and
 * the last group moves on through the flow. An
 * optional group can be skipped. Back walks the groups before leaving the step.
 */
export function BusinessDocumentsStep() {
  const { dispatch } = useVerificationContext();
  const config = useVerificationConfig();
  const t = useText();
  const groups = businessDocumentGroups(config.business, t);
  // The file picker below serves the camera's Upload and the upload error
  // sheet's "Choose another file"; this names the group it picks for.
  const filePicker = useRef<HTMLInputElement>(null);
  const pickTarget = useRef<BusinessDocumentGroup | null>(null);
  const docs = useGroupUpload({
    chooseFile: (target) => {
      pickTarget.current = target;
      filePicker.current?.click();
    },
  });
  const [active, setActive] = useState(() => firstOpenGroupIndex(groups, docs.uploads));

  const index = Math.min(active, Math.max(groups.length - 1, 0));
  const group = groups[index];
  const hasUpload = group ? groupUpload(group, docs.uploads) !== null : true;
  const canContinue = group ? canLeaveGroup(group, docs.uploads) : true;

  const open = (next: number) => {
    docs.clearError();
    setActive(next);
  };

  const handleContinue = () => {
    if (!canContinue) return;
    if (index < groups.length - 1) {
      open(index + 1);
      return;
    }
    const next = nextBusinessStep('business-documents', config);
    dispatch(next === 'submitted' ? { type: 'SUBMIT_VERIFICATION' } : { type: 'SET_STEP', payload: next });
  };

  const handleBack = () => {
    if (index > 0) open(index - 1);
    else dispatch({ type: 'SET_STEP', payload: prevBusinessStep('business-documents', config) });
  };

  // "Take a photo" on a group's card: the SDK's own camera, its Upload the
  // file picker, as proof of address (2026-12-12). The step's content hides
  // under it.
  const cameraGroup = groups.find((g) => g.key === docs.camera.target) ?? null;
  const savingPhoto = photoSaving(docs.pendingPhoto);

  return (
    <>
    {docs.camera.open && cameraGroup && (
      <PhotoCamera
        title={cameraGroup.title}
        instruction={t(PHOTO_COPY.fitDocument)}
        fileName={photoFileName(cameraGroup.title)}
        // Shown at once; the upload runs behind the preview (PendingPhotoCard).
        onPhoto={(file) => docs.savePhoto(cameraGroup, file)}
        onDismiss={docs.camera.dismiss}
        onUpload={() => {
          pickTarget.current = cameraGroup;
          filePicker.current?.click();
        }}
      />
    )}
    {docs.uploadErrorSheet}
    <input
      ref={filePicker}
      type="file"
      accept={BUSINESS_DOC_ACCEPTED_MIMES.join(',')}
      className="hidden"
      onChange={(e) => {
        const picked = e.target.files?.[0];
        const target = pickTarget.current ?? cameraGroup;
        pickTarget.current = null;
        if (picked && target) void docs.upload(target, picked);
        e.target.value = '';
      }}
    />
    <div className={cn('space-y-6 animate-slide-up', docs.camera.open && 'hidden')}>
      <StepHeader
        title={t('business.documents.title')}
        description={t('business.documents.description')}
        onBack={handleBack}
      />

      {group && <GroupStack groups={groups} active={index} docs={docs} onOpen={open} />}

      <Button
        onClick={handleContinue}
        disabled={!canContinue || docs.uploading !== null || savingPhoto}
        aria-busy={savingPhoto || undefined}
        variant={!hasUpload && canContinue && !savingPhoto ? 'outline' : 'default'}
        className="w-full"
      >
        {savingPhoto ? (
          <SavingLabel />
        ) : !hasUpload && canContinue ? (
          t('business.documents.skip')
        ) : index < groups.length - 1 ? (
          t('business.documents.next')
        ) : (
          t('common.continue')
        )}
      </Button>
      {/* Desktop only, while a document is still to come: take them on a
          phone instead (lib/phone-capture.ts), under the action as on the ID step. */}
      {groups.some((g) => groupUpload(g, docs.uploads) === null) && docs.uploading === null && (
        <PhoneCaptureOffer step='business-documents' />
      )}
    </div>
    </>
  );
}
