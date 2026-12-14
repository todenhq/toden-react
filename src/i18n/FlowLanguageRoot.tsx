'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useOptionalVerificationConfig } from '../context/VerificationConfigContext';
import { recordLanguageChange } from '../lib/step-log';
import { browserLocales, resolveLanguage } from './language';
import { useThemeRoot } from '../lib/sdk-frame-context';
import { LanguageChoiceContext, useFlowLanguage } from './useFlowLanguage';

/**
 * Marks the flow with its language and writing direction, so right-to-left
 * languages lay out from the right and screen readers pronounce the text in
 * the right language. The inline content takes it from the wrapper; dialogs
 * and sheets render into the portal frame (the theme root), which gets the
 * same attributes.
 */
export function FlowLanguageRoot({ children }: { children: ReactNode }) {
  // A language chosen in the flow (the header's picker) holds for the rest of it.
  const [chosen, setChosen] = useState<string | null>(null);
  // The language on screen, so a pick is recorded from it to the new one on
  // the journey ("Changed the language from English to French").
  const configured = useOptionalVerificationConfig()?.language;
  const shown = useRef('en');
  shown.current = resolveLanguage(chosen ?? configured, browserLocales());
  const choose = useCallback((code: string) => {
    recordLanguageChange(shown.current, resolveLanguage(code, browserLocales()));
    setChosen(code);
  }, []);
  const choice = useMemo(() => ({ chosen, choose }), [chosen, choose]);
  return (
    <LanguageChoiceContext.Provider value={choice}>
      <FlowDirectionRoot>{children}</FlowDirectionRoot>
    </LanguageChoiceContext.Provider>
  );
}

function FlowDirectionRoot({ children }: { children: ReactNode }) {
  const { code, rtl } = useFlowLanguage();
  const dir = rtl ? 'rtl' : 'ltr';
  const themeRoot = useThemeRoot();
  useEffect(() => {
    if (!themeRoot) return;
    themeRoot.setAttribute('dir', dir);
    themeRoot.setAttribute('lang', code);
  }, [themeRoot, dir, code]);
  return (
    <div dir={dir} lang={code} className="contents">
      {children}
    </div>
  );
}
