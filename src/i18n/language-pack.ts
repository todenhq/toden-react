import { LANGUAGE_PACKS, type LanguagePack } from './locales';

// Each language's pack is its own chunk, loaded once on first use and kept for
// the page's lifetime. English has no pack: the defaults are English.

const loaded = new Map<string, LanguagePack>();
const pending = new Map<string, Promise<LanguagePack | null>>();

/** The pack if it is already loaded, else null. */
export function cachedLanguagePack(code: string): LanguagePack | null {
  return loaded.get(code) ?? null;
}

/**
 * Loads a language's pack. Resolves null for English, for a language with no
 * pack, and when the chunk fails to load (the flow then reads in English
 * rather than not at all).
 */
export function loadLanguagePack(code: string): Promise<LanguagePack | null> {
  const ready = loaded.get(code);
  if (ready) return Promise.resolve(ready);
  const load = LANGUAGE_PACKS[code];
  if (!load) return Promise.resolve(null);
  let promise = pending.get(code);
  if (!promise) {
    promise = load()
      .then((pack) => {
        loaded.set(code, pack);
        return pack;
      })
      .catch(() => null)
      .finally(() => pending.delete(code));
    pending.set(code, promise);
  }
  return promise;
}
