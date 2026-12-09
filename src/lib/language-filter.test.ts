import { describe, expect, it } from 'vitest';
import { SUPPORTED_LANGUAGES } from '../i18n/languages.g';
import { filterLanguages, languageBadge } from './language-filter';
import { mergeWorkflowConfig } from './workflow-merge';

describe('the header language picker', () => {
  it('finds a language by its own name, its English name or its code', () => {
    expect(filterLanguages(SUPPORTED_LANGUAGES, '')).toHaveLength(SUPPORTED_LANGUAGES.length);
    expect(filterLanguages(SUPPORTED_LANGUAGES, 'français').map((l) => l.code)).toEqual(['fr']);
    expect(filterLanguages(SUPPORTED_LANGUAGES, 'arabic').map((l) => l.code)).toEqual(['ar']);
    expect(filterLanguages(SUPPORTED_LANGUAGES, 'pt-b').map((l) => l.code)).toEqual(['pt-BR']);
    expect(filterLanguages(SUPPORTED_LANGUAGES, 'klingon')).toEqual([]);
  });

  it('names the language by its code in capitals', () => {
    expect(languageBadge('en')).toBe('EN');
    expect(languageBadge('pt-BR')).toBe('PT-BR');
  });

  it('is offered by the workflow unless the app says otherwise', () => {
    expect(mergeWorkflowConfig({ languageSelector: true } as never, {} as Record<string, unknown>)['languageSelector']).toBe(true);
    expect(mergeWorkflowConfig({ languageSelector: true } as never, { languageSelector: false } as Record<string, unknown>)['languageSelector']).toBe(false);
  });
});
