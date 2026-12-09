import type { TextEntry } from '../types';

/** A check that failed, the selfie review, and the upload behind it. */
export const PRESENCE_OUTCOME_ENTRIES: TextEntry[] = [
  { key: 'presence.failed.timeout', label: 'Error: time ran out', default: "Time's up. Please try again." },
  { key: 'presence.failed.faceLost', label: 'Error: face lost', default: 'Face lost. Please try again.' },
  {
    key: 'presence.failed.loadError',
    label: 'Error: detection failed to load',
    default: 'Failed to load liveness detection. Check your connection and try again.',
    multiline: true,
  },
  {
    key: 'presence.failed.flash',
    label: 'Error: screen reflection not verified',
    default: "We couldn't verify the screen reflection. Hold still, face the screen, and try again.",
    multiline: true,
  },
  {
    key: 'presence.failed.faceSwap',
    label: 'Error: face continuity not verified',
    default: "We couldn't verify face continuity. Keep your face steady in the frame and try again.",
    multiline: true,
  },
  {
    key: 'presence.failed.attemptsLeft.one',
    label: 'Attempts left: one',
    default: '{count} attempt left.',
    placeholders: ['count'],
  },
  {
    key: 'presence.failed.attemptsLeft.other',
    label: 'Attempts left: several',
    default: '{count} attempts left.',
    placeholders: ['count'],
  },
  {
    key: 'presence.declined.title',
    label: 'Declined after too many attempts: title',
    default: "We couldn't verify your face",
  },
  {
    key: 'presence.declined.description',
    label: 'Declined after too many attempts: description',
    default:
      'The face check did not succeed in the attempts allowed, so this verification has ended. Contact the organisation that sent it if you need help.',
    multiline: true,
  },
  { key: 'presence.failed.generic', label: 'Error: something went wrong', default: 'Something went wrong.' },
  { key: 'presence.tryAgainButton', label: 'Try again button', default: 'Try Again' },
  { key: 'presence.review.title', label: 'Review: title', default: 'Selfie Captured' },
  { key: 'presence.review.description', label: 'Review: description', default: 'Review your selfie before continuing.' },
  {
    key: 'presence.review.restoredDescription',
    label: 'Review: description for a saved selfie',
    default: 'Your selfie from earlier is saved. Continue, or retake it if you prefer.',
    multiline: true,
  },
  { key: 'presence.review.doneTitle', label: 'Finished step: title', default: 'Selfie already taken' },
  {
    key: 'presence.review.doneDescription',
    label: 'Finished step: description',
    default: 'You have completed this step. There is nothing more to do here.',
    multiline: true,
  },
  { key: 'presence.review.restoredBadge', label: 'Review: saved selfie badge', default: 'Selfie already captured' },
  {
    key: 'presence.review.retrying',
    label: 'Review: upload retrying',
    default: 'Upload failed. Retrying ({attempt}/{total})…',
    placeholders: ['attempt', 'total'],
  },
  {
    key: 'presence.review.blurry',
    label: 'Review: blurry selfie notice',
    default:
      'This photo looks blurry. For the best chance of a match, retake it holding the phone steady until your face is sharp.',
    multiline: true,
  },
  {
    key: 'presence.check.noFace',
    label: 'Selfie check: no face read',
    default: 'We could not see your face clearly enough to match it. Take the selfie again, facing the camera in good light.',
    multiline: true,
  },
  {
    key: 'presence.check.blurry',
    label: 'Selfie check: blurry',
    default: 'Your selfie is blurry, so it may not match. Take it again, holding the phone steady until your face is sharp.',
    multiline: true,
  },
  {
    key: 'presence.check.dark',
    label: 'Selfie check: too dark',
    default: 'Your selfie is too dark, so it may not match. Take it again somewhere brighter, with the light on your face.',
    multiline: true,
  },
  {
    key: 'presence.check.small',
    label: 'Selfie check: face too far',
    default: 'Your face is too far from the camera, so it may not match. Take it again, holding the phone closer.',
    multiline: true,
  },
  { key: 'presence.check.retake', label: 'Selfie check: take it again button', default: 'Take it again' },
  { key: 'presence.check.checking', label: 'Selfie check: checking', default: 'Checking your selfie…' },
  { key: 'presence.check.handoverTitle', label: 'Checking a selfie (no review): title', default: 'Checking your selfie' },
  { key: 'presence.check.handoverDescription', label: 'Checking a selfie (no review): description', default: 'This only takes a moment.' },
  { key: 'presence.review.captured', label: 'Full-screen review: selfie captured', default: 'Selfie captured' },
  { key: 'presence.review.saving', label: 'Full-screen review: saving', default: 'Saving your selfie…' },
  { key: 'presence.review.retryUpload', label: 'Review: retry upload button', default: 'Retry Upload' },
  { key: 'presence.review.compressing', label: 'Review: compressing', default: 'Compressing image...' },
  {
    key: 'presence.upload.failed',
    label: 'Error: selfie not sent',
    default: 'Your selfie could not be sent. Check your connection and try again.',
    multiline: true,
  },
  { key: 'presence.review.selfieAlt', label: 'Review: selfie description', default: 'Selfie preview' },
];
