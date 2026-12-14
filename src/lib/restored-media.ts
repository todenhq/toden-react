import { useEffect, useState } from 'react';
import type { VerificationApi } from '../services/api';
import { useOptionalVerificationConfig } from '../context/VerificationConfigContext';
import { useOptionalVerificationContext } from '../context/VerificationContext';

// ─── A restored upload's picture, fetched back from the server ──────────────
//
// Saved progress carries only media ids, so after a resume, a reload or a
// phone's hand-back a step knows WHAT was uploaded but has no bytes to show:
// it drew a ticked blank page where the photo was (user, 2026-12-12: "the
// preview should always load, even when the session was resumed, or
// continued from another device"). The server serves an upload back to the
// session that holds it (`GET /session/:sessionId/media/:mediaId`); this asks
// once per id for the session and hands the picture over as a File, so every
// page that shows a fresh upload shows a restored one the same way. A page
// asks once while it is mounted, so nothing loops; a failure is forgotten, so
// a later mount may ask again.

/** Where a restored picture stands: nothing to fetch, on its way, here, or not coming. */
export type RestoredMedia =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; file: File }
  | { status: 'failed' };

interface Entry {
  promise: Promise<File | null>;
  /** Set once settled: the File, or null when it is not coming. */
  settled?: { file: File | null };
}

const cache = new Map<string, Entry>();
const keyOf = (sessionId: string, mediaId: string) => `${sessionId}\u0000${mediaId}`;

/** The File a fetched preview becomes, typed as the server sent it so a PDF is drawn as one. */
function asFile(blob: Blob, mediaId: string): File {
  return new File([blob], mediaId, { type: blob.type });
}

/**
 * The restored upload's picture: asked once per session and id, shared by
 * every page that shows it. Resolves null when it cannot be had.
 */
export function loadRestoredMedia(api: Pick<VerificationApi, 'sessionMediaPreview'>, sessionId: string, mediaId: string): Promise<File | null> {
  const key = keyOf(sessionId, mediaId);
  const known = cache.get(key);
  if (known) return known.promise;
  const entry: Entry = {
    promise: api.sessionMediaPreview(sessionId, mediaId).then(
      (blob) => asFile(blob, mediaId),
      () => {
        // Forgotten, so a later mount may ask again (an upload made moments
        // ago is served once its progress save lands); a mounted page never
        // asks twice, so nothing loops.
        cache.delete(key);
        return null;
      },
    ),
  };
  cache.set(key, entry);
  void entry.promise.then((file) => { entry.settled = { file }; });
  return entry.promise;
}

/** What is already known about a restored picture, without asking. */
export function knownRestoredMedia(sessionId: string, mediaId: string): RestoredMedia {
  const settled = cache.get(keyOf(sessionId, mediaId))?.settled;
  if (!settled) return { status: 'loading' };
  return settled.file ? { status: 'ready', file: settled.file } : { status: 'failed' };
}

/** Forgets every fetched picture. Tests only. */
export function resetRestoredMedia(): void {
  cache.clear();
}

/**
 * The picture of a restored upload: `idle` when there is nothing to fetch
 * (no id, a fresh upload in hand, or no session), else loading, ready or
 * failed. Safe outside a flow (idle), so a page drawn on its own is unchanged.
 */
export function useRestoredMedia(mediaId: string | null | undefined, enabled = true): RestoredMedia {
  const api = useOptionalVerificationConfig()?.api ?? null;
  const sessionId = useOptionalVerificationContext()?.state.sessionId ?? null;
  const active = enabled && !!api && !!sessionId && !!mediaId;
  const [media, setMedia] = useState<RestoredMedia>(() =>
    active ? knownRestoredMedia(sessionId!, mediaId!) : { status: 'idle' });

  useEffect(() => {
    if (!active) {
      setMedia({ status: 'idle' });
      return;
    }
    let live = true;
    setMedia(knownRestoredMedia(sessionId!, mediaId!));
    void loadRestoredMedia(api!, sessionId!, mediaId!).then((file) => {
      if (live) setMedia(file ? { status: 'ready', file } : { status: 'failed' });
    });
    return () => { live = false; };
  }, [active, api, sessionId, mediaId]);

  return media;
}
