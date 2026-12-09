// The language the flow was shown in, sent with the submission so the
// verification's result can say which language the person read
// (`metadata.device.flowLanguage`, user decision 2026-12-08). Mirrors the
// React Native SDK's i18n/shown-language.ts and the Flutter SDK's
// shown_language.dart.

import { FALLBACK_LANGUAGE } from './language';
import type { FlowLanguage } from './useFlowLanguage';

/**
 * The flow's language as the screens showed it: the configured or picked
 * `language` (`auto` reads the browser's), matched to a supported one, as
 * useFlowLanguage resolves it, or English where its translations never
 * arrived (the screens were English). Read from the flow's language state,
 * the same `code` and `pack` every text on the screens is drawn from.
 */
export function shownLanguage(flow: Pick<FlowLanguage, 'code' | 'pack'>): string {
  return flow.code !== FALLBACK_LANGUAGE && flow.pack ? flow.code : FALLBACK_LANGUAGE;
}
