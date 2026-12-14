'use client';

import React, { useMemo, useRef } from 'react';
import { useVerificationContext, VerificationDispatchScope } from '../context/VerificationContext';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { createTestResultGate, testResultAskDue } from '../lib/test-result-gate';
import { useTestResultSheet } from './TestResultSheetHost';

/**
 * Wraps the step on screen. On the flow's opening step (`active`), while the
 * Test result sheet is due (lib/test-result-gate.ts), the step's move on is
 * held and the flow's sheet opens (TestResultSheetHost); its Continue saves
 * the pick and makes the move, and closing it drops the move. Elsewhere the
 * step's dispatch goes straight through. The provider is always there, so the
 * opening step is not remounted when it becomes the opening one.
 */
export function TestResultGate({ active, children }: { active: boolean; children: React.ReactNode }) {
  const { state, dispatch } = useVerificationContext();
  const config = useVerificationConfig();
  const opener = useTestResultSheet();
  const live = useRef({ state, active, due: false, opener });
  live.current = {
    state,
    active,
    due: testResultAskDue(config.serverConfig, config.previewMode === true, state),
    opener,
  };
  const gate = useMemo(() => {
    const built = createTestResultGate({
      dispatch,
      state: () => live.current.state,
      // Without a sheet to ask with, nothing is held.
      due: () => live.current.active && live.current.due && live.current.opener !== null,
      ask: () => live.current.opener?.ask({ onContinue: (pick) => built.confirm(pick), onClose: () => built.dismiss() }),
    });
    return built;
  }, [dispatch]);

  return <VerificationDispatchScope dispatch={gate.dispatch}>{children}</VerificationDispatchScope>;
}
