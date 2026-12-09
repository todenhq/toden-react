import type { TextEntry } from '../types';

/**
 * What screen readers hear on the address screens (map, search, photos), and
 * the sandbox "Test result" box an operator sees off production. Not
 * customisable.
 */
export const ADDRESS_LABEL_ENTRIES: TextEntry[] = [
  { key: 'address.line.pending', label: 'Pin address: still loading (screen readers)', default: 'Finding the address…' },
  { key: 'address.map.label', label: 'Map: label', default: 'Map. Drag to position the pin on your address.' },
  { key: 'address.map.loading', label: 'Map: loading', default: 'Loading map…' },
  { key: 'address.map.zoomIn', label: 'Map: zoom in button', default: 'Zoom in' },
  { key: 'address.map.zoomOut', label: 'Map: zoom out button', default: 'Zoom out' },
  { key: 'address.search.label', label: 'Search: box label', default: 'Search your address' },
  { key: 'address.search.button', label: 'Search: button label', default: 'Search' },
  { key: 'address.locate.label', label: 'Locate button: label', default: 'Move the pin to my current location' },
  { key: 'address.entrance.streetLabel', label: 'Entrance: street imagery label', default: 'Street imagery. Drag to look around.' },
  { key: 'address.photo.removeLabel', label: 'Entrance photo: remove button label', default: 'Remove photo' },
  { key: 'address.review.mapAlt', label: 'Review: map picture description', default: 'Map of the pinned location' },
  { key: 'address.review.streetViewAlt', label: 'Review: entrance picture description', default: 'Street View entrance' },
  { key: 'address.review.editPin', label: 'Review: edit the pin label', default: 'Edit the pinned location' },
  { key: 'address.sandbox.label', label: 'Test result: label', default: 'Test result' },
  { key: 'address.sandbox.attested', label: 'Test result: attested', default: 'Attested' },
  { key: 'address.sandbox.corroborated', label: 'Test result: corroborated', default: 'Corroborated' },
  { key: 'address.sandbox.collected', label: 'Test result: collected', default: 'Collected' },
  { key: 'address.sandbox.mismatch', label: 'Test result: mismatch', default: 'Mismatch' },
  {
    key: 'address.sandbox.hint',
    label: 'Test result: hint',
    default: '{outcome} is returned instead of judging the pin.',
    placeholders: ['outcome'],
  },
];
