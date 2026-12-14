'use client';

import React, { createContext, useContext, useMemo, useRef, useState } from 'react';
import { useVerificationContext } from '../context/VerificationContext';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { testResultChoices, testResultControlShown, type TestResultChoice } from '../lib/test-result';
import { testResultChangeRequest, type TestResultSheetRequest } from '../lib/test-result-gate';
import { TestResultSheet } from './TestResultSheet';

// The one Test result sheet of a flow, and how it is opened (2026-12-12): the
// opening step's Continue asks for the first pick (TestResultGate), and the
// header's tester control (TestResultControl) opens it in change mode, the
// current pick selected, whose Continue saves the new pick and leaves the flow
// where it is. Closing it, either way, changes nothing.

export interface TestResultSheetOpener {
  /** Opens the sheet for this request. */
  ask: (request: TestResultSheetRequest) => void;
  /** The header control's pick while it shows (lib/test-result.ts testResultControlShown), else null. */
  control: { pick: TestResultChoice } | null;
  /** Opens the sheet in change mode. */
  change: () => void;
}

const TestResultSheetContext = createContext<TestResultSheetOpener | null>(null);

/** The flow's sheet opener; null outside a flow that hosts one. */
export function useTestResultSheet(): TestResultSheetOpener | null {
  return useContext(TestResultSheetContext);
}

/** Holds the flow's sheet: around the header and the step. */
export function TestResultSheetHost({ children }: { children: React.ReactNode }) {
  const { state, dispatch } = useVerificationContext();
  const config = useVerificationConfig();
  const [request, setRequest] = useState<TestResultSheetRequest | null>(null);
  const [open, setOpen] = useState(false);
  const pick = useRef(state.testOutcome);
  pick.current = state.testOutcome;

  const shown = testResultControlShown({
    served: config.serverConfig,
    previewMode: config.previewMode === true,
    chosen: state.testOutcomeChosen,
    pick: state.testOutcome,
    submitted:
      state.verificationId !== null ||
      state.currentStep === 'submitted' ||
      state.sessionCancelled !== null ||
      state.sessionDeclined !== null ||
      state.sessionRepeat !== null,
  });

  const value = useMemo<TestResultSheetOpener>(() => {
    const ask = (next: TestResultSheetRequest) => {
      setRequest(next);
      setOpen(true);
    };
    return {
      ask,
      control: shown ? { pick: state.testOutcome } : null,
      change: () => ask(testResultChangeRequest(pick.current, dispatch)),
    };
  }, [shown, state.testOutcome, dispatch]);

  return (
    <TestResultSheetContext.Provider value={value}>
      {children}
      <TestResultSheet
        open={open}
        choices={testResultChoices(config.serverConfig.environment)}
        current={request?.current}
        onClose={() => {
          setOpen(false);
          request?.onClose?.();
        }}
        onContinue={(next) => {
          setOpen(false);
          request?.onContinue(next);
        }}
      />
    </TestResultSheetContext.Provider>
  );
}
