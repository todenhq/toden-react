import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_TEXTS } from './catalogue';

// i18n/sources.json (repo root) is what gets translated. If this SDK's English
// changed without re-extracting, the new wording would never be translated.
// Fix: pnpm i18n:extract (then pnpm i18n:translate and pnpm i18n:generate).

const SOURCES = join(new URL('.', import.meta.url).pathname, '../../../../i18n/sources.json');

function textsInSources(sdk: string): Record<string, string> {
  const sources = JSON.parse(readFileSync(SOURCES, 'utf8')) as Record<string, string[]>;
  const out: Record<string, string> = {};
  for (const [english, keys] of Object.entries(sources)) {
    for (const k of keys) if (k.startsWith(`${sdk}:`)) out[k.slice(sdk.length + 1)] = english;
  }
  return out;
}

// The public repo carries this package alone; the monorepo's CI runs this.
describe.skipIf(!existsSync(SOURCES))('translation sources', () => {
  it('hold exactly this SDK’s current English', () => {
    const shown = Object.fromEntries(Object.entries(DEFAULT_TEXTS).filter(([, t]) => t.trim()));
    expect(textsInSources('react')).toEqual(shown);
  });
});
