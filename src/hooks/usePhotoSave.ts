'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { savePhoto, type PendingPhoto } from '../lib/photo-save';

// The step's side of a camera photo (lib/photo-save.ts): which photo is being
// saved behind its preview, Try again for the same photo, and dropping it when
// the person retakes or removes it. One at a time, as there is one camera.
// Mirrors the React Native SDK's screens/usePhotoSave.ts.

type Save = (file: File) => Promise<boolean>;
type Job = { key: string; file: File; save: Save };

export function usePhotoSave(): {
  pending: PendingPhoto | null;
  /** Show `file` for `key` now, and save it with `save` behind it. */
  start: (key: string, file: File, save: Save) => void;
  /** The same photo again, after a failure. */
  retry: () => void;
  /** Forget it (a retake, or the document removed). */
  discard: () => void;
} {
  const [pending, setPending] = useState<PendingPhoto | null>(null);
  const job = useRef<Job | null>(null);
  // A newer photo (or a discard) wins: a slower, older save reports nothing.
  const run = useRef(0);

  const start = useCallback((key: string, file: File, save: Save) => {
    job.current = { key, file, save };
    const id = ++run.current;
    void savePhoto(
      () => save(file),
      (status) => {
        if (run.current !== id) return;
        setPending(status ? { key, file, status } : null);
        if (!status) job.current = null;
      },
    );
  }, []);

  const retry = useCallback(() => {
    const last = job.current;
    if (last) start(last.key, last.file, last.save);
  }, [start]);

  const discard = useCallback(() => {
    run.current += 1;
    job.current = null;
    setPending(null);
  }, []);

  return useMemo(() => ({ pending, start, retry, discard }), [pending, start, retry, discard]);
}
