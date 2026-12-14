import type { TextEntry } from '../types';

/**
 * The flow's chrome and shared controls: header buttons, progress, selects,
 * file previews, the hosted page's own screens, camera failures and the
 * still-being-checked track. Mostly what screen readers hear. Not
 * customisable.
 */
export const GENERAL_CHROME_TEXTS: TextEntry[] = [
  { key: 'general.dialog.title', label: 'Dialog: title (screen readers)', default: 'Identity Verification' },
  { key: 'general.dialog.description', label: 'Dialog: description (screen readers)', default: 'Verify your identity with Toden' },
  { key: 'general.header.lightMode', label: 'Header: light mode button', default: 'Switch to light mode' },
  { key: 'general.header.darkMode', label: 'Header: dark mode button', default: 'Switch to dark mode' },
  { key: 'general.header.fullscreen', label: 'Header: fullscreen button', default: 'Fullscreen' },
  { key: 'general.header.exitFullscreen', label: 'Header: exit fullscreen button', default: 'Exit fullscreen' },
  {
    key: 'general.header.logoNamed',
    label: 'Logo description: with the company name',
    default: '{company} logo',
    placeholders: ['company'],
  },
  { key: 'general.header.logo', label: 'Logo description: header', default: 'Company logo' },
  { key: 'general.attribution.logo', label: 'Logo description: footer', default: 'Organisation logo' },
  { key: 'general.goBack', label: 'Back button label', default: 'Go back' },
  {
    key: 'general.progress.step',
    label: 'Progress: step of steps',
    default: 'Step {step} of {count}',
    placeholders: ['step', 'count'],
  },
  {
    key: 'general.multiId.progress',
    label: 'Progress: ID of IDs',
    default: 'ID {number} of {count}',
    placeholders: ['number', 'count'],
  },
  { key: 'general.select.placeholder', label: 'Select: placeholder', default: 'Select an option' },
  { key: 'general.select.search', label: 'Select: search placeholder', default: 'Search…' },
  { key: 'general.select.filter', label: 'Select: search label', default: 'Filter options' },
  { key: 'general.select.noMatches', label: 'Select: no matches', default: 'No matches' },
  { key: 'general.country.search', label: 'Country list: search label', default: 'Search countries' },
  { key: 'general.phone.countryCode', label: 'Phone: country code label', default: 'Country calling code' },
  { key: 'general.clearSearch', label: 'Search: clear button', default: 'Clear' },
  {
    key: 'general.fieldValue',
    label: 'Field and its value (screen readers)',
    default: '{label}: {value}',
    placeholders: ['label', 'value'],
  },
  { key: 'general.date.pick', label: 'Date: picker title', default: 'Pick a date' },
  {
    key: 'general.filePreview.open',
    label: 'File preview: open button',
    default: 'Preview {document}',
    placeholders: ['document'],
  },
  {
    key: 'general.filePreview.dialog',
    label: 'File preview: dialog label',
    default: 'Preview of {document}',
    placeholders: ['document'],
  },
  { key: 'general.filePreview.close', label: 'File preview: close button', default: 'Close preview' },
  {
    key: 'general.filePreview.thumbnail',
    label: 'File preview: thumbnail description',
    default: '{document} preview',
    placeholders: ['document'],
  },
  { key: 'general.hosted.submitted.title', label: 'Hosted page: already submitted, title', default: 'Verification submitted' },
  {
    key: 'general.hosted.submitted.description',
    label: 'Hosted page: already submitted, description (embedded)',
    default: 'This has already been sent for review. There is nothing more for you to do.',
    multiline: true,
  },
  {
    key: 'general.hosted.submitted.descriptionTab',
    label: 'Hosted page: already submitted, description (own tab)',
    default: 'This has already been sent for review. There is nothing more for you to do, and you can close this tab.',
    multiline: true,
  },
  { key: 'general.hosted.unavailable.title', label: 'Hosted page: link unavailable, title', default: 'Link unavailable' },
  {
    key: 'general.hosted.unavailable.description',
    label: 'Hosted page: link unavailable, description',
    default: 'This verification link has expired or already been used. Return to your computer to start again.',
    multiline: true,
  },
  {
    key: 'general.hosted.invalidLink',
    label: 'Hosted page: link no longer valid',
    default: 'This verification link is no longer valid.',
  },
  {
    key: 'general.configError.invalidApiKey',
    label: 'Unable to start: invalid API key',
    default: 'Invalid API key. Please check the API key configured in the SDK.',
  },
  {
    key: 'general.configError.forbidden',
    label: 'Unable to start: API key not permitted',
    default: 'This API key is not permitted to use the verification SDK.',
  },
  {
    key: 'general.trigger.verifyWith',
    label: 'Open button: with the company name',
    default: 'Verify with {company}',
    placeholders: ['company'],
  },
  { key: 'general.trigger.verify', label: 'Open button', default: 'Verify Identity' },
  {
    key: 'general.flowError.notFound',
    label: 'Unable to start: flow not found',
    default: 'This verification flow does not exist, is not published, or does not belong to this API key.',
    multiline: true,
  },
  {
    key: 'general.flowError.forbidden',
    label: 'Unable to start: flow not permitted',
    default: 'This API key is not permitted to use this flow.',
  },
  {
    key: 'general.flowError.network',
    label: 'Unable to start: flow network error',
    default: 'Network error while loading the verification flow. Please check your connection and reload.',
    multiline: true,
  },
  {
    key: 'general.flowError.failed',
    label: 'Unable to start: flow failed to load',
    default: 'Failed to load the verification flow.',
  },
  {
    key: 'general.camera.permissionDenied',
    label: 'Camera: permission denied',
    default: 'Camera permission denied. Please allow camera access and try again.',
  },
  { key: 'general.camera.notFound', label: 'Camera: none found', default: 'No camera found on this device.' },
  { key: 'general.camera.failed', label: 'Camera: could not start', default: 'Camera access failed' },
  // hooks/useCameraColour: an infrared or black and white feed, refused before the liveness and a document photo.
  {
    key: 'general.camera.noColour',
    label: 'Camera: no colour in the picture',
    default: 'Your camera is showing a black and white picture. Turn on a light, or switch to another camera.',
    multiline: true,
  },
  { key: 'general.camera.switch', label: 'Camera: switch to another camera', default: 'Switch camera' },
  // components/viewfinder/CameraChooser.tsx: the document camera's list of cameras.
  { key: 'general.camera.select', label: 'Camera list: title', default: 'Select camera' },
  { key: 'general.camera.inUse', label: 'Camera list: the camera in use', default: 'In use' },
  {
    key: 'general.camera.numbered',
    label: 'Camera list: a camera without a name, by its place',
    default: 'Camera {n}',
    placeholders: ['n'],
  },
  { key: 'general.verificationPending.step1.stage', label: 'Still being checked: step 1 stage', default: 'Done' },
  { key: 'general.verificationPending.step1.title', label: 'Still being checked: step 1 title', default: 'Details received' },
  {
    key: 'general.verificationPending.step1.caption',
    label: 'Still being checked: step 1 caption',
    default: 'We have everything we need from you.',
  },
  { key: 'general.verificationPending.step2.stage', label: 'Still being checked: step 2 stage', default: 'Now' },
  { key: 'general.verificationPending.step2.title', label: 'Still being checked: step 2 title', default: 'Being checked' },
  {
    key: 'general.verificationPending.step2.caption',
    label: 'Still being checked: step 2 caption',
    default: 'This can take a little while.',
  },
  { key: 'general.verificationPending.step3.stage', label: 'Still being checked: step 3 stage', default: 'Next' },
  { key: 'general.verificationPending.step3.title', label: 'Still being checked: step 3 title', default: "You'll hear back" },
  {
    key: 'general.verificationPending.step3.caption',
    label: 'Still being checked: step 3 caption',
    default: "We'll let you know the result.",
  },
];
