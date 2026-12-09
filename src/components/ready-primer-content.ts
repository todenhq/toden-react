import { createElement } from 'react';
import { DIRECTION_GESTURES, GesturePreview } from '../steps/liveness/GesturePreview';
import { DocumentScanPreview } from '../steps/DocumentScanPreview';
import type { DocumentSpecimenSubject } from './viewfinder/DocumentGhost';
import { FlashOff, Glasses, IdCard, ScanFace, ScanLine, Sun, Timer } from './icons';
import { DEFAULT_TEXTS } from '../i18n/catalogue';
import type { ReadyPrimerProps } from './ReadyPrimer';

/**
 * Copy for the two "here's what happens next" screens, in ONE place.
 *
 * Both the real capture steps and the builder-preview placeholder render these,
 * and the preview's whole job is to show what end users will see — so the two
 * must never drift. Keeping the strings here rather than inline in each step is
 * what makes that guarantee cheap.
 */
export type ReadyContent = Pick<
  ReadyPrimerProps,
  'icon' | 'hero' | 'title' | 'body' | 'ownBodyOnly' | 'ownTitleOnly' | 'heroBoxed' | 'checklist' | 'textKeys'
>;

// `textKeys` name the catalogue entries (`primer.*`) ReadyPrimer shows, so a
// workflow's copy and the flow's language reach every screen that spreads one
// of these in; `title`, `body` and the checklist are their English defaults,
// read from the catalogue so the words live in one place.
const english = (key: string): string => DEFAULT_TEXTS[key] ?? '';

export const READY_DOCUMENT: ReadyContent = {
  icon: ScanLine,
  // A document in the camera's frame being read. The step puts in the
  // document the person chose (documentReady).
  hero: createElement(DocumentScanPreview, {
    subject: { idType: null, title: 'Document', country: null },
    twoSided: true,
    accent: '#5645F5',
  }),
  title: english('primer.document.title'),
  body: english('primer.document.body'),
  checklist: [
    { icon: IdCard, label: english('primer.document.checklist1') },
    { icon: Sun, label: english('primer.document.checklist2') },
    { icon: Timer, label: english('primer.document.checklist3') },
  ],
  textKeys: {
    title: 'primer.document.title',
    body: 'primer.document.body',
    checklist: ['primer.document.checklist1', 'primer.document.checklist2', 'primer.document.checklist3'],
  },
};

export const READY_LIVENESS: ReadyContent = {
  icon: ScanFace,
  // The camera's own window, with a cartoon person running through the
  // gestures the camera may ask for.
  hero: createElement(GesturePreview),
  title: english('primer.selfie.title'),
  // The picture above the title shows what is about to happen, so the stock
  // sentence under it is left out. A workflow's own sentence is still shown.
  body: '',
  ownBodyOnly: true,
  // No "put your face in the circle": the picture above shows the window, and
  // the camera says it when the face is not in it (user, 2026-11-16).
  checklist: [
    { icon: Glasses, label: english('primer.selfie.checklist2') },
    { icon: Sun, label: english('primer.selfie.checklist4') },
    { icon: FlashOff, label: english('primer.selfie.checklist5') },
  ],
  textKeys: {
    title: 'primer.selfie.title',
    body: 'primer.selfie.body',
    checklist: ['primer.selfie.checklist2', 'primer.selfie.checklist4', 'primer.selfie.checklist5'],
  },
};

/** The head directions set: the person in the window turns left and right and
 *  looks up and down, as the camera will ask. */
export const READY_LIVENESS_DIRECTIONS: ReadyContent = {
  ...READY_LIVENESS,
  hero: createElement(GesturePreview, { gestures: DIRECTION_GESTURES }),
};

/** Passive Liveness asks for no gestures, so its picture shows none, and a
 *  workflow's own description for it is kept apart. */
export const READY_LIVENESS_PASSIVE: ReadyContent = {
  ...READY_LIVENESS,
  // Nothing to copy: the person in the window holds still, as they will.
  hero: createElement(GesturePreview, { gestures: [] }),
  textKeys: { ...READY_LIVENESS.textKeys!, body: 'primer.selfie.bodyPassive' },
};

/**
 * The document screen for the document the person chose: the camera guide's
 * own sample of it being read (turning over only when it has two sides), and
 * its short name in the words (`{document}` in the texts: "Passport", not
 * "International Passport").
 */
export function documentReady(document: {
  /** Its name as the step shows it (shortDocumentLabel). */
  name: string;
  /** What the camera guide draws: its ID type, title and country. */
  subject: Omit<DocumentSpecimenSubject, 'side'>;
  twoSided: boolean;
  /** The workflow's colour, which the sample is printed in. */
  accent: string;
}): ReadyContent & { textVars: Record<string, string> } {
  return {
    ...READY_DOCUMENT,
    hero: createElement(DocumentScanPreview, {
      subject: document.subject,
      twoSided: document.twoSided,
      accent: document.accent,
    }),
    // Mid-sentence, a common noun reads in lower case: "Have your passport
    // with you" (2026-12-02, as the mobile SDKs).
    textVars: { document: inSentence(document.name) },
    // The step's heading above already names the document and says what to
    // do, so the stock title and sentence under the picture are left out
    // (user, 2026-11-16). A workflow's own words for them are still shown.
    ownTitleOnly: true,
    ownBodyOnly: true,
    // The document's picture stands on the page with its frame marks: a box
    // round it was a frame round a frame (redesign 2026-12-02).
    heroBoxed: false,
  };
}

/** The document kinds named by common nouns, which a sentence writes in lower case. */
const COMMON_NOUN = /^(passport|international|driver['’]s|national|residence|voter['’]s|identity)\b/i;

/**
 * PURE. A document's name as it reads mid-sentence: "Have your passport with
 * you", not "Have your Passport with you". Only names that are common nouns
 * are lowered, and an abbreviation keeps its capitals ("national ID"); a
 * proper name ("Ghana Card") or an abbreviation ("NIN slip") stays as it is.
 * Mirrors the React Native SDK's readyPrimerContent.ts inSentence.
 */
export function inSentence(name: string): string {
  if (!COMMON_NOUN.test(name.trim())) return name;
  return name
    .split(' ')
    .map((word) => (word.length > 1 && word === word.toUpperCase() ? word : word.toLowerCase()))
    .join(' ');
}
