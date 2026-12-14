'use client';

import { useEffect, useState } from 'react';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { cachedSandboxList } from '../lib/sandbox-list-cache';
import { testIdsOffered, type SandboxTestId } from '../lib/test-ids';

/**
 * The server's test IDs for this ID type, while `wanted` (a number-only ID) and
 * the server environment simulates them; empty everywhere else and until they arrive.
 * One list per API client and ID type (lib/sandbox-list-cache.ts).
 */
export function useTestIds(country: string, idType: string | null | undefined, wanted: boolean): SandboxTestId[] {
  const config = useVerificationConfig();
  const ask = wanted && Boolean(idType) && testIdsOffered(config.serverConfig.environment) && !config.previewMode;
  const [rows, setRows] = useState<{ key: string; list: SandboxTestId[] }>({ key: '', list: [] });
  const key = `${country}/${idType ?? ''}`;
  useEffect(() => {
    if (!ask || !idType) return;
    let live = true;
    void cachedSandboxList(config.api, `test-ids/${key}`, () => config.api.sandboxTestIds(country, idType)).then((list) => {
      if (live) setRows({ key, list });
    });
    return () => {
      live = false;
    };
  }, [ask, config.api, country, idType, key]);
  return ask && rows.key === key ? rows.list : [];
}
