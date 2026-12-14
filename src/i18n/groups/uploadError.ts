import type { TextGroup } from '../types';

// The upload error sheet (components/UploadErrorSheet.tsx): what a failed
// upload says, by kind (lib/upload-error.ts). Not customisable. The same keys
// and English as the React Native and Flutter SDKs, so each language
// translates them once.

export const UPLOAD_ERROR_TEXTS: TextGroup = {
  id: 'uploadError',
  title: 'Upload errors',
  entries: [
    { key: 'uploadError.offline.title', label: 'Upload error: no connection, title', default: 'No internet connection' },
    {
      key: 'uploadError.offline.body',
      label: 'Upload error: no connection, line',
      default: 'Check your connection and try again. Your document has not been sent.',
      multiline: true,
    },
    { key: 'uploadError.timeout.title', label: 'Upload error: too slow, title', default: 'The upload took too long' },
    {
      key: 'uploadError.timeout.body',
      label: 'Upload error: too slow, line',
      default: 'Your connection may be slow. Try again, or move somewhere with a stronger signal. Your document has not been sent.',
      multiline: true,
    },
    { key: 'uploadError.tooLarge.title', label: 'Upload error: file too large, title', default: 'File too large' },
    {
      key: 'uploadError.tooLarge.body',
      label: 'Upload error: file too large, line',
      default: 'This file is bigger than we can accept. Choose a smaller file or take a photo instead.',
      multiline: true,
    },
    { key: 'uploadError.fileType.title', label: 'Upload error: file type, title', default: 'File type not supported' },
    {
      key: 'uploadError.fileType.body',
      label: 'Upload error: file type, line',
      default: 'We cannot read this kind of file. Choose a photo (JPG, PNG or WebP) or a PDF.',
      multiline: true,
    },
    { key: 'uploadError.server.title', label: 'Upload error: server, title', default: 'Our server could not take it' },
    {
      key: 'uploadError.server.body',
      label: 'Upload error: server, line',
      default: 'Something went wrong on our side. Try again in a moment.',
      multiline: true,
    },
    { key: 'uploadError.other.title', label: 'Upload error: other, title', default: 'Upload failed' },
    {
      key: 'uploadError.other.body',
      label: 'Upload error: other, line',
      default: 'Your document could not be sent. Try again.',
      multiline: true,
    },
    { key: 'uploadError.retry', label: 'Upload error: try again', default: 'Try again' },
    { key: 'uploadError.close', label: 'Upload error: close', default: 'Close' },
    { key: 'uploadError.chooseAnother', label: 'Upload error: choose another file', default: 'Choose another file' },
  ],
};
