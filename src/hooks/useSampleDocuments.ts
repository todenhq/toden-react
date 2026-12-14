'use client';

import { useEffect, useState } from 'react';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { sampleDocumentsOffered, type SampleDocument } from '../lib/sample-documents';

type SampleApi = { sampleDocuments(): Promise<SampleDocument[]> };

// One list per API client: the samples change only with a server deploy, and
// every document input of a run asks for the same list.
const lists = new WeakMap<object, Promise<SampleDocument[]>>();

function listFor(api: SampleApi): Promise<SampleDocument[]> {
  let list = lists.get(api);
  if (!list) {
    // A failed list offers nothing and is asked again next time.
    list = api.sampleDocuments().catch(() => {
      lists.delete(api);
      return [];
    });
    lists.set(api, list);
  }
  return list;
}

/** The server's sample documents, in Sandbox only; empty everywhere else and until they arrive. */
export function useSampleDocuments(): SampleDocument[] {
  const config = useVerificationConfig();
  const offered = sampleDocumentsOffered(config.serverConfig.environment);
  const [samples, setSamples] = useState<SampleDocument[]>([]);
  useEffect(() => {
    if (!offered) return;
    let live = true;
    void listFor(config.api).then((list) => {
      if (live) setSamples(list);
    });
    return () => {
      live = false;
    };
  }, [offered, config.api]);
  return offered ? samples : [];
}
