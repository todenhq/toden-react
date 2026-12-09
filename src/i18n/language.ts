import { LANGUAGE_ALIASES, SUPPORTED_LANGUAGES } from './languages.g';

/** The language used when nothing else is asked for or nothing matches. */
export const FALLBACK_LANGUAGE = 'en';

/** Asks for the person's own language, read from their browser or device. */
export const AUTO_LANGUAGE = 'auto';

const CODES = new Map(SUPPORTED_LANGUAGES.map((l) => [l.code.toLowerCase(), l.code]));
const ALIASES = new Map(Object.entries(LANGUAGE_ALIASES).map(([from, to]) => [from.toLowerCase(), to]));
const RTL = new Set(SUPPORTED_LANGUAGES.filter((l) => l.rtl).map((l) => l.code));

/**
 * The supported language a locale tag names, or null. Tries the whole tag,
 * then language plus script (zh-Hant), then language plus region (pt-BR), then
 * the language alone (pt-PT reads as pt), each also against the aliases.
 */
export function matchLanguage(tag: string | null | undefined): string | null {
  const parts = (tag ?? '').trim().replace(/_/g, '-').split('-').filter(Boolean);
  if (parts.length === 0) return null;
  const language = parts[0];
  const rest = parts.slice(1);
  const script = rest.find((p) => p.length === 4);
  const region = rest.find((p) => p.length === 2 || /^\d{3}$/.test(p));
  const candidates = [parts.join('-'), script && `${language}-${script}`, region && `${language}-${region}`, language];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const key = candidate.toLowerCase();
    const found = CODES.get(key) ?? ALIASES.get(key);
    if (found) return found;
  }
  return null;
}

/**
 * The language to show the flow in. Nothing asked for keeps English, as every
 * flow did before languages existed. `auto` takes the first of the person's
 * own languages the flow supports. A code the flow does not support also falls
 * back to the person's languages, then English.
 */
export function resolveLanguage(requested: string | null | undefined, deviceLocales: readonly string[]): string {
  const asked = requested?.trim();
  if (!asked) return FALLBACK_LANGUAGE;
  if (asked.toLowerCase() !== AUTO_LANGUAGE) {
    const match = matchLanguage(asked);
    if (match) return match;
  }
  for (const locale of deviceLocales) {
    const match = matchLanguage(locale);
    if (match) return match;
  }
  return FALLBACK_LANGUAGE;
}

/** Whether the language is written right to left. */
export function isRightToLeft(code: string): boolean {
  return RTL.has(code);
}

/** The browser's preferred languages, most preferred first; none on the server. */
export function browserLocales(): string[] {
  if (typeof navigator === 'undefined') return [];
  if (Array.isArray(navigator.languages) && navigator.languages.length) return [...navigator.languages];
  return navigator.language ? [navigator.language] : [];
}
