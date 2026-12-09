import type { SupportedLanguage } from '../i18n/languages.g';

/** PURE. The languages whose native name, English name or code contains the query. */
export function filterLanguages(languages: readonly SupportedLanguage[], query: string): SupportedLanguage[] {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return [...languages];
  return languages.filter(
    (l) => l.native.toLocaleLowerCase().includes(q) || l.english.toLowerCase().includes(q) || l.code.toLowerCase().startsWith(q),
  );
}

/** PURE. How the header names a language: its code in capitals ("EN", "PT-BR"). */
export function languageBadge(code: string): string {
  return code.toUpperCase();
}
