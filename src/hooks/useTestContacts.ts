'use client';

import { useEffect, useState } from 'react';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { cachedSandboxList } from '../lib/sandbox-list-cache';
import { testIdsOffered } from '../lib/test-ids';
import type { TestContact, TestContactChannel } from '../lib/test-contacts';

/**
 * The server's test numbers (for the phone field's dial-code `country`, asked
 * again when it changes) or test emails, while the server environment
 * simulates sends; empty everywhere else and until they arrive. A phone list
 * waits for the field to report its country. One list per API client, channel
 * and country (lib/sandbox-list-cache.ts).
 */
export function useTestContacts(channel: TestContactChannel, country: string | null | undefined): TestContact[] {
  const config = useVerificationConfig();
  const forCountry = channel === 'phone' ? (country ?? '').toUpperCase() : '';
  const ask =
    testIdsOffered(config.serverConfig.environment) && !config.previewMode && (channel === 'email' || forCountry !== '');
  const [rows, setRows] = useState<{ key: string; list: TestContact[] }>({ key: '', list: [] });
  const key = `${channel}/${forCountry}`;
  useEffect(() => {
    if (!ask) return;
    let live = true;
    void cachedSandboxList(config.api, `test-contacts/${key}`, () =>
      config.api.sandboxTestContacts(channel, forCountry || null),
    ).then((list) => {
      if (live) setRows({ key, list });
    });
    return () => {
      live = false;
    };
  }, [ask, config.api, channel, forCountry, key]);
  return ask && rows.key === key ? rows.list : [];
}
