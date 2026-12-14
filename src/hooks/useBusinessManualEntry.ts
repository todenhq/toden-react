'use client';

// "Not in the registry?" under the company search, and the way back.
//
// Choosing to type the company in settles the check as `manual`: the full
// details form opens at once, its continue asks no register (Core checks the
// number at submission), and outside production the test result is pinned to
// "not found", as production would answer. Going back to the search clears it
// all. The rule is lib/business-register-gap.ts's manualEntryChange; mirrors
// the RN store's setBusinessManualEntry and the Flutter notifier's.
import { useCallback } from 'react';
import { useVerificationContext } from '../context/VerificationContext';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { manualEntryChange } from '../lib/business-register-gap';

export function useBusinessManualEntry(): (on: boolean) => void {
  const { state, dispatch } = useVerificationContext();
  const config = useVerificationConfig();
  const isSandbox = config.serverConfig?.environment !== 'PRODUCTION';
  const sandboxOutcome = state.business.sandboxOutcome;
  return useCallback(
    (on: boolean) => {
      const { details, check } = manualEntryChange(on, { sandboxOutcome, isSandbox });
      if (Object.keys(details).length > 0) dispatch({ type: 'SET_BUSINESS_DETAILS', payload: details });
      dispatch({ type: 'SET_BUSINESS_CHECK', payload: check });
    },
    [dispatch, isSandbox, sandboxOutcome],
  );
}
