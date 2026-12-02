'use client';

import { useLayoutEffect } from 'react';
import { useVerificationContext } from '../context/VerificationContext';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { multiIdEvidenceStep } from '../lib/multi-id';

/**
 * An ID's own screen (its number or its capture) opened with no ID picked on a
 * multi-ID run whose IDs are committed has nothing to show: it read "Scan Your
 * ID Document" with every ID ticked, and Back from it offered every ID (user,
 * 2026-12-02). Whatever route led here, the last ID is reopened instead, on
 * its own screen with what it held, as Back from the selfie does. Before the
 * browser paints, so the empty screen is never seen.
 */
export function useReopenEmptyCheck(enabled = true): boolean {
  const { state, dispatch } = useVerificationContext();
  const config = useVerificationConfig();
  const last = state.multiIdSlots[state.multiIdSlots.length - 1];
  const empty = enabled && !state.selectedIdType && last != null;
  useLayoutEffect(() => {
    if (!empty || !last) return;
    dispatch({
      type: 'UNCOMMIT_MULTI_ID_SLOT',
      payload: { step: multiIdEvidenceStep(config.getIdTypeDefinition(last.idType)) },
    });
  }, [empty, last, config, dispatch]);
  return empty;
}
