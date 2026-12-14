import { useEffect, useRef, useState } from 'react';
import { useVerificationContext } from '../context/VerificationContext';
import { useRestoredMedia, type RestoredMedia } from '../lib/restored-media';

// ─── An ID's restored sides, brought back as photos ──────────────────────────
//
// A resumed attempt (or an earlier multi-ID check stepped back into) holds the
// sides' upload ids and no photos, so the document step opened on the camera
// as if nothing had been taken. The sides are fetched back
// (lib/restored-media.ts) and put in the state as the captured photos, so the
// step opens on its review with them, exactly as after a capture; Continue
// works as it does for any review. A side that cannot be had leaves the step
// on the camera, as before (user, 2026-12-12).

/** PURE. The upload a side should fetch back: one with an id and no photo, while the step asks. */
export function restorableSide(enabled: boolean, mediaId: string | undefined, image: string | null): string | null {
  return enabled && mediaId && !image ? mediaId : null;
}

/** PURE. Still waiting on a side: on its way, or here and not yet in the state as a photo. */
export function sideStillRestoring(mediaId: string | null, media: RestoredMedia): boolean {
  if (!mediaId) return false;
  return media.status === 'loading' || (media.status === 'ready' && media.file.type.startsWith('image/'));
}

/** Reads a fetched photo as the data URL the step keeps its photos in. */
function asDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * Fetches the restored sides of the ID being captured and puts them in the
 * state as its photos. `enabled` only when the step opened with no photo in
 * hand. `restoring` holds the camera back until each side has come or failed.
 */
export function useRestoredDocumentSides(enabled: boolean, twoSided: boolean): { restoring: boolean } {
  const { state, dispatch } = useVerificationContext();
  const frontId = restorableSide(enabled, state.mediaIds.documentFront, state.documentFrontImage);
  const backId = restorableSide(enabled && twoSided, state.mediaIds.documentBack, state.documentBackImage);
  const front = useRestoredMedia(frontId);
  const back = useRestoredMedia(backId);
  const placed = useRef(new Set<string>());
  // A fetched side the browser could not read: given up on, so the camera opens.
  const [unreadable, setUnreadable] = useState<string[]>([]);

  useEffect(() => {
    for (const [mediaId, media] of [[frontId, front], [backId, back]] as const) {
      if (!mediaId || media.status !== 'ready' || placed.current.has(mediaId)) continue;
      if (!media.file.type.startsWith('image/')) continue;
      placed.current.add(mediaId);
      void asDataUrl(media.file).then(
        (image) => dispatch({ type: 'RESTORE_DOCUMENT_PREVIEW', payload: { mediaId, image } }),
        () => setUnreadable((ids) => [...ids, mediaId]),
      );
    }
  }, [frontId, backId, front, back, dispatch]);

  const waiting = (mediaId: string | null, media: RestoredMedia) =>
    sideStillRestoring(mediaId, media) && !unreadable.includes(mediaId!);
  return { restoring: waiting(frontId, front) || waiting(backId, back) };
}
