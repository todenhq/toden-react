import type { TextEntry } from '../types';

// The document step after the camera: picking a photo, cropping it, reviewing
// both sides and the check that asks for a retake when a photo can't be read.

export const UPLOAD_DOCUMENT_REVIEW_ENTRIES: TextEntry[] = [
  // Upload-only screen (and the photo picked from the camera screen).
  { key: 'uploadDocument.upload.dragHere', label: 'Upload: drag a photo (computer)', default: 'Drag a photo here' },
  { key: 'uploadDocument.upload.addFromGallery', label: 'Upload: add a photo (phone)', default: 'Add a photo from your gallery or files' },
  { key: 'uploadDocument.upload.dropToAdd', label: 'Upload: while dragging', default: 'Drop to add this photo' },
  { key: 'uploadDocument.upload.preparing', label: 'Upload: preparing the photo', default: 'Preparing your photo…' },
  {
    key: 'uploadDocument.upload.hint',
    label: 'Upload: hint',
    default: "Use a clear, well-lit photo. You'll be able to crop it next.",
    multiline: true,
  },
  { key: 'uploadDocument.upload.browseComputer', label: 'Upload: browse link (computer)', default: 'Or browse your computer' },
  { key: 'uploadDocument.upload.tapToChoose', label: 'Upload: tap link (phone)', default: 'Tap to choose a photo' },
  { key: 'uploadDocument.upload.tip1', label: 'Upload: tip 1', default: 'Lay the document flat on a plain surface' },
  { key: 'uploadDocument.upload.tip2', label: 'Upload: tip 2', default: 'Keep all four corners inside the photo' },
  { key: 'uploadDocument.upload.tip3', label: 'Upload: tip 3', default: 'Avoid glare, shadows and blur' },

  // Cropping an uploaded photo.
  { key: 'uploadDocument.crop.title', label: 'Crop: title', default: 'Crop Your Document' },
  { key: 'uploadDocument.crop.titleBack', label: 'Crop: title (back)', default: 'Crop Back of Document' },
  {
    key: 'uploadDocument.crop.description',
    label: 'Crop: description',
    default: 'Position the frame so your ID card fills it edge-to-edge.',
    multiline: true,
  },
  { key: 'uploadDocument.crop.heading', label: 'Crop: heading', default: 'Crop to ID Card' },
  { key: 'uploadDocument.crop.hint', label: 'Crop: hint', default: 'Drag to reposition · corner handles to resize' },
  { key: 'uploadDocument.crop.confirm', label: 'Crop: confirm button', default: 'Use photo' },
  { key: 'uploadDocument.crop.rotate', label: 'Crop: rotate button', default: 'Rotate' },

  // Front preview of a two-sided document.
  { key: 'uploadDocument.replace', label: 'Replace button', default: 'Replace' },
  { key: 'uploadDocument.frontPreview.nextScanBack', label: 'Front preview: next (scan)', default: 'Next: Scan Back' },
  { key: 'uploadDocument.frontPreview.nextUploadBack', label: 'Front preview: next (upload)', default: 'Next: Upload Back' },
  { key: 'uploadDocument.frontPreview.continueToReview', label: 'Front preview: continue to review', default: 'Continue to Review' },
  { key: 'uploadDocument.flipBanner', label: 'Flip the card banner', default: 'Good. Now flip your card over to scan the back.' },
  { key: 'uploadDocument.flipDone', label: 'Flip the card: done', default: "I've turned it over" },

  // Review.
  { key: 'uploadDocument.review.photoCaptured', label: 'Review: photo captured', default: 'Photo captured' },
  { key: 'uploadDocument.review.photoAdded', label: 'Review: photo added', default: 'Photo added' },
  { key: 'uploadDocument.review.bothCaptured', label: 'Review: both sides captured', default: 'Both sides captured' },
  { key: 'uploadDocument.review.bothAdded', label: 'Review: both sides added', default: 'Both sides added' },
  { key: 'uploadDocument.review.front', label: 'Review: front label', default: 'Front' },
  { key: 'uploadDocument.review.back', label: 'Review: back label', default: 'Back' },
  { key: 'uploadDocument.review.tapToEnlarge', label: 'Review: tap to enlarge', default: 'Tap a photo to see it larger.' },
  {
    key: 'uploadDocument.review.retrying',
    label: 'Review: retrying the upload',
    default: 'Upload failed. Retrying ({attempt}/{total})…',
    placeholders: ['attempt', 'total'],
  },
  { key: 'uploadDocument.review.uploadFailed', label: 'Review: upload failed', default: 'Upload Failed' },

  // The capture check: a photo the verification could not read.
  { key: 'uploadDocument.check.title', label: 'Check: title', default: 'Check your photos' },
  {
    key: 'uploadDocument.check.wrongCountry',
    label: 'Check: document from another country',
    default: "This document isn't from {country}. Use a document issued in {country}, or change the country you picked.",
    multiline: true,
    placeholders: ['country'],
  },
  { key: 'uploadDocument.check.changeCountry', label: 'Check: change country button', default: 'Change country' },
  // The wrong-country card once the server names the country that issued the
  // document (2026-12-01): {country} is that country, {picked} the one chosen,
  // {doc} the document's word (`uploadDocument.check.doc.*`).
  {
    key: 'uploadDocument.check.issuedIn.title',
    label: 'Check: document from another country, title',
    default: 'This {doc} is from {country}',
    placeholders: ['doc', 'country'],
  },
  {
    key: 'uploadDocument.check.issuedIn.picked',
    label: 'Check: document from another country, the country chosen',
    default: 'You chose {picked}.',
    placeholders: ['picked'],
  },
  {
    key: 'uploadDocument.check.issuedIn.switchBody',
    label: 'Check: document from another country, switch offered',
    default: 'Switch to {country} to continue with this {doc}.',
    multiline: true,
    placeholders: ['country', 'doc'],
  },
  {
    key: 'uploadDocument.check.issuedIn.notOffered',
    label: 'Check: document from a country this verification does not offer',
    default: "{country} isn't offered in this verification. Use a document issued in {picked}.",
    multiline: true,
    placeholders: ['country', 'picked'],
  },
  {
    key: 'uploadDocument.check.issuedIn.unknownTitle',
    label: 'Check: document from another country, title (country not named)',
    default: "This document isn't from {picked}",
    placeholders: ['picked'],
  },
  {
    key: 'uploadDocument.check.issuedIn.useOrChoose',
    label: 'Check: document from another country, use another or choose a country',
    default: 'Use a document issued in {picked}, or choose another country.',
    multiline: true,
    placeholders: ['picked'],
  },
  {
    key: 'uploadDocument.check.issuedIn.useOnly',
    label: 'Check: document from another country, use another (one country offered)',
    default: 'Use a document issued in {picked}.',
    multiline: true,
    placeholders: ['picked'],
  },
  {
    key: 'uploadDocument.check.switchCountry',
    label: "Check: switch to the document's country button",
    default: 'Switch to {country}',
    placeholders: ['country'],
  },
  {
    key: 'uploadDocument.check.scanFrom',
    label: "Check: scan another document button (the chosen country's flag beside it)",
    default: 'Scan another document',
  },
  {
    key: 'uploadDocument.check.uploadFrom',
    label: "Check: upload another document button (the chosen country's flag beside it)",
    default: 'Upload another document',
  },
  // The sheet's comparison of the two countries and the reminder left on the
  // review once the sheet is put away (2026-12-01). {doc} as above.
  { key: 'uploadDocument.check.youChose', label: 'Check: document from another country, caption over the country chosen', default: 'You chose' },
  {
    key: 'uploadDocument.check.yourDoc',
    label: "Check: document from another country, caption over the document's country",
    default: 'Your {doc}',
    placeholders: ['doc'],
  },
  { key: 'uploadDocument.check.seeOptions', label: 'Check: reopen the document from another country sheet', default: 'See options' },
  { key: 'uploadDocument.check.chooseCountry', label: 'Check: choose another country button', default: 'Choose another country' },
  { key: 'uploadDocument.check.doc.passport', label: 'Check: the word for a passport', default: 'passport' },
  { key: 'uploadDocument.check.doc.driversLicence', label: "Check: the word for a driver's licence", default: "driver's licence" },
  { key: 'uploadDocument.check.doc.id', label: 'Check: the word for any other ID', default: 'ID' },
  {
    key: 'uploadDocument.check.notComplete',
    label: 'Check: document cut off',
    default:
      "We couldn't see the whole of your ID. Retake it with all four corners inside the frame and a little space around the edges.",
    multiline: true,
  },
  {
    key: 'uploadDocument.check.blurry',
    label: 'Check: document too blurry',
    default: 'Your photo is blurry. Hold your ID still, in good light, and retake it so the writing is sharp.',
    multiline: true,
  },
  {
    key: 'uploadDocument.check.noFace',
    label: 'Check: no face on the front',
    default:
      "We couldn't see the face in the photo on the front of your ID. Retake it in good light, with the ID out of any plastic cover and no glare over the photo.",
    multiline: true,
  },
  {
    key: 'uploadDocument.check.noBarcode',
    label: 'Check: barcode not readable',
    default:
      "We couldn't read the barcode on the back of your ID. Retake it with the ID out of any plastic cover, flat, filling the frame and with no glare over the barcode.",
    multiline: true,
  },
  { key: 'uploadDocument.retakeFront', label: 'Retake front button', default: 'Retake front' },
  { key: 'uploadDocument.retakeBack', label: 'Retake back button', default: 'Retake back' },
  { key: 'uploadDocument.replaceFront', label: 'Replace front button', default: 'Replace front' },
  { key: 'uploadDocument.replaceBack', label: 'Replace back button', default: 'Replace back' },
  {
    key: 'uploadDocument.review.sideProblem',
    label: 'Review: the name of a side tab whose photo has a problem (read aloud)',
    default: '{side}, needs a new photo',
    placeholders: ['side'],
  },
];
