// ─── A photo off the SDK's camera, saved behind its preview ─────────────────
//
// The camera hands the photo back the moment it exists (the frame frozen at
// the shutter, encoded). The step shows it at once, as the page of the card
// the upload will become, and the size check and the upload run behind it
// while the step's Continue reads "Saving…". A failure stays on the preview
// with Try again (the same photo) and Retake (the camera), never a silent
// wait on the camera.
//
// Free of React so the order can be tested; hooks/usePhotoSave.ts is the hook
// the steps use. Mirrors the React Native SDK's lib/photoSave.ts.

export type PhotoSaveStatus = 'saving' | 'failed';

/** The photo shown while it is saved, or after its save failed. */
export interface PendingPhoto {
  /** Which document it is for (a slot or group key; '' for proof of address). */
  key: string;
  /** The photo as taken: what the preview draws. */
  file: File;
  status: PhotoSaveStatus;
}

/**
 * Runs one save. `report` hears 'saving' first (synchronously, so the preview
 * is drawn before any work starts), then null on success or 'failed'. `run`
 * answers whether the document was stored; a throw counts as a failure.
 */
export async function savePhoto(
  run: () => Promise<boolean>,
  report: (status: PhotoSaveStatus | null) => void,
): Promise<boolean> {
  report('saving');
  let ok = false;
  try {
    ok = await run();
  } catch {
    ok = false;
  }
  report(ok ? null : 'failed');
  return ok;
}

/** The pending photo for one document, or null. */
export function pendingFor(pending: PendingPhoto | null, key: string): PendingPhoto | null {
  return pending && pending.key === key ? pending : null;
}

/** True while some photo of the step is still being saved: Continue waits. */
export function photoSaving(pending: PendingPhoto | null): boolean {
  return pending?.status === 'saving';
}

/** The text keys the preview and Continue use. */
export const PHOTO_SAVE_COPY = {
  /** Under "Saving…" on the preview. */
  taken: 'uploadDocument.photo.taken',
  /** The preview's status, and Continue, while it saves. */
  saving: 'uploadDocument.photo.saving',
  retry: 'uploadDocument.tryAgain',
  retake: 'common.retake',
} as const;
