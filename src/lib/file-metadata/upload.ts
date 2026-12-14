// The details an upload carries: the caller's own (read from the original
// before it was compressed), else a live capture's, else a picked file's read
// now. Bounded in time, so an upload never waits noticeably for it.
import type { MediaUploadType, UploadOptions } from '../../services/api';
import { uploadCameraRole } from '../capture-cameras';
import { liveCaptureMetadata } from './live';
import { readFileMetadata } from './read';
import type { FileMetadataValues } from './types';

const READ_BUDGET_MS = 1_500;

/** The `fileMetadata` an upload sends, or null. Never throws. */
export async function uploadFileMetadata(file: Blob, type: MediaUploadType, opts: UploadOptions): Promise<FileMetadataValues | null> {
  if (opts.fileMetadata !== undefined) return opts.fileMetadata;
  const role = uploadCameraRole(type, opts);
  if (role) return liveCaptureMetadata(role);
  if (opts.capture !== 'upload') return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), READ_BUDGET_MS); });
  try {
    return await Promise.race([readFileMetadata(file), late]);
  } finally {
    clearTimeout(timer);
  }
}
