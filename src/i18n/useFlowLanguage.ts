'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useOptionalVerificationConfig } from '../context/VerificationConfigContext';
import { browserLocales, isRightToLeft, resolveLanguage } from './language';
import { cachedLanguagePack, loadLanguagePack } from './language-pack';
import type { LanguagePack } from './locales';

export interface FlowLanguage {
  /** The supported language the flow is shown in, e.g. `fr` or `pt-BR`. */
  code: string;
  /** Written right to left (Arabic, Hebrew, Persian). */
  rtl: boolean;
  /** The language's translations, or null for English or while it loads. */
  pack: LanguagePack | null;
}

/**
 * The language the flow is shown in: the configured `language` (`auto` reads
 * the browser's), matched to a supported one, with its translations.
 */
/**
 * A language the person chose in the flow (the header's picker), over the
 * configured one, and how to choose one. FlowLanguageRoot provides it.
 */
export interface LanguageChoice {
  chosen: string | null;
  choose: (code: string) => void;
}

export const LanguageChoiceContext = createContext<LanguageChoice | null>(null);

/** The flow's language choice, or null outside a FlowLanguageRoot. */
export function useLanguageChoice(): LanguageChoice | null {
  return useContext(LanguageChoiceContext);
}

export function useFlowLanguage(): FlowLanguage {
  const chosen = useContext(LanguageChoiceContext)?.chosen;
  const configured = useOptionalVerificationConfig()?.language;
  const requested = chosen ?? configured;
  const code = useMemo(() => resolveLanguage(requested, browserLocales()), [requested]);
  const pack = useLanguagePack(code);
  return useMemo(() => ({ code, rtl: isRightToLeft(code), pack }), [code, pack]);
}

/**
 * The language's pack, or null until it has loaded (texts read in English for
 * that moment). Re-renders once it arrives.
 */
export function useLanguagePack(code: string): LanguagePack | null {
  const [pack, setPack] = useState<LanguagePack | null>(() => cachedLanguagePack(code));
  useEffect(() => {
    let live = true;
    setPack(cachedLanguagePack(code));
    void loadLanguagePack(code).then((next) => {
      if (live) setPack(next);
    });
    return () => {
      live = false;
    };
  }, [code]);
  return pack;
}
