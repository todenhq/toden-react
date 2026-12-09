'use client';

import { useMemo } from 'react';
import { useOptionalVerificationConfig } from '../context/VerificationConfigContext';
import { browserLocales, resolveLanguage } from '../i18n/language';
import { createTextFn } from '../i18n/translate';
import { useText } from '../i18n/useText';
import { useLanguagePack } from '../i18n/useFlowLanguage';

/**
 * The words on the button that opens the flow: "Verify with {company}", or
 * "Verify Identity" with no company name, in the flow's language. Inside the
 * flow it reads the flow's language; before the flow has resolved (the
 * placeholder button) there is no flow yet, so it reads the `language` asked for.
 */
export function TriggerLabel({ companyName, language }: { companyName?: string; language?: string }) {
  const inFlow = useText();
  const insideFlow = useOptionalVerificationConfig() !== null;
  const code = useMemo(() => resolveLanguage(language, browserLocales()), [language]);
  const pack = useLanguagePack(code);
  const standalone = useMemo(() => createTextFn(undefined, code, {}, pack), [code, pack]);
  const t = insideFlow ? inFlow : standalone;
  return <>{companyName ? t('general.trigger.verifyWith', { company: companyName }) : t('general.trigger.verify')}</>;
}
