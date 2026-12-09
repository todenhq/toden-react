'use client';

import { useMemo } from 'react';
import { useOptionalVerificationConfig } from '../context/VerificationConfigContext';
import { createTextFn } from './translate';
import { useFlowLanguage } from './useFlowLanguage';
import type { TextFn } from './types';

/**
 * `t(key, vars?)` for the current workflow, in the flow's language: its custom
 * copy in that language, else the SDK's translation, else the English chain
 * (see resolveText). `{firstName}`, `{lastName}` and `{businessName}` are
 * filled from `userData` everywhere, so any text may use them. Outside a
 * VerificationConfigProvider it returns the defaults.
 */
export function useText(): TextFn {
  const config = useOptionalVerificationConfig();
  const { code, pack } = useFlowLanguage();
  const texts = config?.texts;
  const firstName = config?.userData?.firstName;
  const lastName = config?.userData?.lastName;
  const businessName = config?.userData?.businessName;
  return useMemo(
    () => createTextFn(texts, code, { firstName, lastName, businessName }, pack),
    [texts, code, pack, firstName, lastName, businessName],
  );
}

/**
 * The SDK's own wording in the flow's language, with no workflow copy: what a
 * screen compares against to tell the org's own words from the stock ones.
 * Comparing against `defaultText` (English) instead would mistake every
 * translated stock text for the org's own in another language.
 */
export function useStockText(): TextFn {
  const config = useOptionalVerificationConfig();
  const { code, pack } = useFlowLanguage();
  const firstName = config?.userData?.firstName;
  const lastName = config?.userData?.lastName;
  const businessName = config?.userData?.businessName;
  return useMemo(
    () => createTextFn(undefined, code, { firstName, lastName, businessName }, pack),
    [code, pack, firstName, lastName, businessName],
  );
}
