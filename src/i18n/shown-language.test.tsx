// The language the flow was shown in, sent with the submission (user decision 2026-12-08).
// node:fs / node:path are declared in __tests__/node-builtins.d.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const configured: { language?: string } = {};
vi.mock('../context/VerificationConfigContext', () => ({
  useOptionalVerificationConfig: () => configured,
}));

import { loadLanguagePack } from './language-pack';
import { shownLanguage } from './shown-language';
import { LanguageChoiceContext, useFlowLanguage } from './useFlowLanguage';
import { buildSubmitMetadata } from '../steps/submit-helpers';

const SRC = join(new URL('..', import.meta.url).pathname);
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

/** What the submission would carry, from the flow's language state as the screens hold it. */
function Shown() {
  return <>{shownLanguage(useFlowLanguage())}</>;
}

/** The shown language for a configured language, and a language picked in the header. */
function shownFor(language: string | undefined, picked: string | null = null): string {
  configured.language = language;
  return renderToStaticMarkup(
    <LanguageChoiceContext.Provider value={{ chosen: picked, choose: () => {} }}>
      <Shown />
    </LanguageChoiceContext.Provider>,
  );
}

beforeAll(async () => {
  // Translations that arrived: French and Brazilian Portuguese. German never loads.
  await loadLanguagePack('fr');
  await loadLanguagePack('pt-BR');
});

afterEach(() => vi.unstubAllGlobals());

describe('the language the flow was shown in', () => {
  it('is the picked or configured language once its translations are in', () => {
    expect(shownLanguage({ code: 'pt-BR', pack: { Hello: 'Olá' } })).toBe('pt-BR');
    expect(shownFor('pt-BR')).toBe('pt-BR');
    // The header's pick wins over the configured language.
    expect(shownFor('en', 'fr')).toBe('fr');
  });

  it('reads the browser for auto', () => {
    vi.stubGlobal('navigator', { languages: ['fr-FR', 'en-GB'], language: 'fr-FR' });
    expect(shownFor('auto')).toBe('fr');
  });

  it('is English where the translations never arrived, because the screens were English', () => {
    expect(shownLanguage({ code: 'fr', pack: null })).toBe('en');
    expect(shownFor('de')).toBe('en');
    expect(shownFor(undefined)).toBe('en');
  });

  it('rides metadata.device beside the device details', () => {
    const metadata = buildSubmitMetadata({ requestId: 'consumer' }, 'kyc_1', false, 'fr');
    expect(metadata?.requestId).toBe('kyc_1');
    expect((metadata?.device as Record<string, unknown>).flowLanguage).toBe('fr');
  });

  it('travels with every submission: individual, business and the applicant leg', () => {
    const step = read('steps/SubmittedStep.tsx');
    expect(step).toContain('const flowLanguage = shownLanguage(useFlowLanguage());');
    expect(step).toContain('requestId, flowLanguage, onRetry });');
    const business = read('steps/submit-business.ts');
    for (const source of [step, business]) {
      const calls = source.match(/buildSubmitMetadata\([^)]*\)/g) ?? [];
      expect(calls.length).toBeGreaterThan(0);
      for (const call of calls) expect(call).toMatch(/, flowLanguage\)$/);
    }
    expect(business.match(/buildSubmitMetadata\(/g)).toHaveLength(2);
    expect(business).toContain('result.applicantKeyPersonId, flowLanguage)');
  });
});
