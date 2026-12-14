import { defaultText } from '../i18n/translate';
import type { TextFn } from '../i18n/types';
import { documentName } from './document-names';

// ─── Document label for the capture chrome ──────────────────────────────────
//
// Port of the Flutter SDK's `shortDocumentLabel` in widgets/document_info_pill.dart.

/**
 * The document's name, short enough to sit in a pill beside a flag.
 *
 * The catalogue label is written for a PICKER, where "International Passport"
 * disambiguates. In the viewfinder it is redundant twice over: the country is
 * already shown by the flag next to it, and nobody is choosing anything at that
 * point — they are aiming a camera.
 *
 * Keyed off the ID TYPE rather than trimmed from the string, so it holds for
 * every country's passport whatever its catalogue label says, including the
 * server-supplied labels that arrive for countries the SDK has no local entry
 * for. Trimming a prefix would work for "International Passport" and quietly
 * fail for the next wording.
 *
 * Hints keep the full label — the same rule as Flutter. A hint is a sentence
 * ("Point the camera at your …"), where the fuller name still reads naturally.
 *
 * Nigeria's Permanent Voter's Card is "Voter's Card" outside the picker, so
 * the check reads "Checking your voter's card" (user, 2026-12-11), as the
 * Flutter SDK has always named it.
 *
 * In the flow's language (`t`): a name the SDK knows is translated
 * (lib/document-names.ts); any other label is shown as it is.
 */
export function shortDocumentLabel(
  idType: string | null | undefined,
  label: string,
  t: TextFn = defaultText,
): string {
  if (idType === 'passport') return t('selectDocument.name.passport');
  if (idType === 'pvc') return t('selectDocument.name.votersCard');
  return documentName(label, t);
}
