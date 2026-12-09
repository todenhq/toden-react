import type { TextEntry } from '../types';

/** The language picker in the flow's header (components/LanguageMenu.tsx). Not customisable. */
export const WELCOME_LANGUAGE_TEXTS: TextEntry[] = [
  { key: 'welcome.language.title', label: 'Language picker: title', default: 'Language' },
  {
    key: 'welcome.language.change',
    label: 'Language picker: header button (screen readers)',
    default: 'Change language, now {language}',
    placeholders: ['language'],
  },
  { key: 'welcome.language.search', label: 'Language picker: search field', default: 'Search languages' },
  { key: 'welcome.language.noMatch', label: 'Language picker: nothing found', default: 'No language matches your search' },
  { key: 'welcome.language.close', label: 'Language picker: close', default: 'Close language picker' },
];
