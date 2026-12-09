import type { TextEntry } from '../types';

/**
 * The chip step's fixed copy (not customisable): the intro before the read
 * (lib/nfc-intro.ts), the read's stages (lib/nfc-read-stages.ts) and the
 * result panel. A passport and a card each get their own whole sentence.
 */
export const NFC_DETAIL_TEXTS: TextEntry[] = [
  { key: 'nfc.intro.titlePassport', label: 'Intro: title (passport)', default: 'Your passport has a chip' },
  { key: 'nfc.intro.titleCard', label: 'Intro: title (card)', default: 'Your card has a chip' },
  {
    key: 'nfc.intro.descriptionPassport',
    label: 'Intro: description (passport)',
    default: 'Your phone can read it to confirm your passport is genuine. Here is how.',
    multiline: true,
  },
  {
    key: 'nfc.intro.descriptionCard',
    label: 'Intro: description (card)',
    default: 'Your phone can read it to confirm your card is genuine. Here is how.',
    multiline: true,
  },
  { key: 'nfc.intro.scanPhotoPage', label: 'Intro: scan the photo page', default: 'Scan the photo page' },
  { key: 'nfc.intro.photoPageScanned', label: 'Intro: photo page scanned', default: 'Photo page scanned' },
  { key: 'nfc.intro.photoPageCaption', label: 'Intro: photo page caption', default: 'Its printed code unlocks the chip.' },
  { key: 'nfc.intro.closePassport', label: 'Intro: close your passport', default: 'Close your passport' },
  { key: 'nfc.intro.closePassportCaption', label: 'Intro: close your passport caption', default: 'Lay it on a flat surface.' },
  { key: 'nfc.intro.layCardFlat', label: 'Intro: lay your card flat', default: 'Lay your card flat' },
  {
    key: 'nfc.intro.layCardFlatCaption',
    label: 'Intro: lay your card flat caption',
    default: 'On a table or another flat surface.',
  },
  {
    key: 'nfc.intro.placeOnCover',
    label: 'Intro: place the phone (passport)',
    default: 'Place your phone on the front cover',
  },
  { key: 'nfc.intro.placeOnCard', label: 'Intro: place the phone (card)', default: 'Place your phone on the card' },
  { key: 'nfc.intro.restIphone', label: 'Intro: where to rest an iPhone', default: 'Rest the top of your iPhone on it.' },
  {
    key: 'nfc.intro.restAndroid',
    label: 'Intro: where to rest an Android phone',
    default: 'Rest the middle of the back of your phone on it.',
  },
  { key: 'nfc.intro.restOther', label: 'Intro: where to rest a phone', default: 'Rest the back of your phone on it.' },
  { key: 'nfc.intro.holdStill', label: 'Intro: hold still', default: 'Hold still for a few seconds' },
  {
    key: 'nfc.intro.holdStillPassport',
    label: 'Intro: hold still caption (passport)',
    default: 'If nothing happens, try the back cover.',
  },
  {
    key: 'nfc.intro.holdStillCard',
    label: 'Intro: hold still caption (card)',
    default: 'Keep both still until the read finishes.',
  },
  { key: 'nfc.intro.beforeLead', label: 'Intro: before you start', default: 'Before you start' },
  { key: 'nfc.intro.beforeTap', label: 'Intro: before you start action', default: 'Take off a thick phone case' },
  { key: 'nfc.stage.waiting', label: 'Reading: waiting for the chip', default: 'Waiting for the chip' },
  { key: 'nfc.stage.authenticating', label: 'Reading: unlocking', default: 'Unlocking the chip' },
  { key: 'nfc.stage.readingData', label: 'Reading: document details', default: 'Reading document details' },
  { key: 'nfc.stage.readingSecurity', label: 'Reading: security data', default: 'Reading security data' },
  { key: 'nfc.stage.readingPhoto', label: 'Reading: photo', default: 'Reading photo' },
  { key: 'nfc.stage.readingDetails', label: 'Reading: extra details', default: 'Reading extra details' },
  { key: 'nfc.stage.done', label: 'Reading: chip read', default: 'Chip read' },
  { key: 'nfc.read.label', label: 'Reading: progress label', default: 'Reading the chip' },
  { key: 'nfc.read.keepStill', label: 'Reading: keep still', default: 'Keep still until this finishes.' },
  {
    key: 'nfc.illustration.label',
    label: 'Illustration description',
    default: 'A phone held close to the chip in your document',
  },
  { key: 'nfc.success.title', label: 'Chip read: title', default: 'Chip read' },
  {
    key: 'nfc.success.fromChip',
    label: 'Chip read: details shown',
    default: 'These details come from your {document}’s secure chip.',
    placeholders: ['document'],
  },
  {
    key: 'nfc.success.read',
    label: 'Chip read: no details',
    default: 'The secure chip in your {document} was read.',
    placeholders: ['document'],
  },
  {
    key: 'nfc.success.securityUnread',
    label: 'Chip read: security file unread',
    default:
      'The document’s security file could not be read, so the chip data cannot be fully verified. You can scan again or continue.',
    multiline: true,
  },
  { key: 'nfc.success.scanAgain', label: 'Chip read: scan again button', default: 'Scan again' },
  { key: 'nfc.success.photoAlt', label: 'Chip read: photo description', default: "Photo from the document's chip" },
  { key: 'nfc.summary.nameOnChip', label: 'Details: name on the chip', default: 'Name on the chip' },
  { key: 'nfc.summary.name', label: 'Details: name', default: 'Name' },
  { key: 'nfc.summary.documentNumber', label: 'Details: document number', default: 'Document number' },
  {
    key: 'nfc.summary.row',
    label: 'Details: row read aloud',
    default: '{label}, {value}',
    placeholders: ['label', 'value'],
  },
];
