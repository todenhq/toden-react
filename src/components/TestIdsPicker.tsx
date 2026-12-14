'use client';

import React from 'react';
import { TestDataControl, TestDataSheetBody, type TestDataRow, type TestDataSheetContent } from './TestDataPicker';
import { selectedTestId, testIdLabel, type SandboxTestId } from '../lib/test-ids';
import { useText } from '../i18n';

// The tester's "Test data" control at the end of the ID number field's label
// row (lib/test-ids.ts), and its "Test IDs" sheet: the shared test data picker
// (TestDataPicker) with one row per outcome, its label and the number at the
// end. Picking a row fills the field, closes the sheet and puts focus back in
// the field; nothing is submitted.

type TestIdRow = TestDataRow & { testId: SandboxTestId };

const rowKey = (row: SandboxTestId) => `${row.outcome}-${row.number}`;

/** PURE. The sheet's content for a list of test IDs and the field's value. */
function testIdsSheet(testIds: readonly SandboxTestId[], value: string | null | undefined, t: (key: string) => string) {
  const current = selectedTestId(testIds, value);
  const rows: TestIdRow[] = testIds.map((testId) => ({
    key: rowKey(testId),
    tone: testId.tone,
    label: testIdLabel(testId, t),
    value: testId.number,
    testId,
  }));
  const sheet: TestDataSheetContent<TestIdRow> = {
    title: t('testIds.title'),
    body: t('testIds.body'),
    rows,
    selectedKey: current ? rowKey(current) : null,
  };
  return sheet;
}

export function TestIdsControl({
  testIds,
  onFill,
  field,
  value,
}: {
  /** The server's rows, already known to be offered (lib/test-ids.ts testIdsControlShown). */
  testIds: readonly SandboxTestId[];
  /** Puts the picked number in the field, as typing it would. */
  onFill: (value: string) => void;
  /** The field, to take focus back once the sheet closes. */
  field: React.RefObject<HTMLInputElement | null>;
  /** What the field holds now: its test ID's row shows selected. */
  value?: string | null;
}) {
  const t = useText();
  return (
    <TestDataControl
      controlLabel={t('testIds.control')}
      sheet={testIdsSheet(testIds, value, t)}
      field={field}
      testId="test-ids-control"
      // The shared control fills, closes and refocuses in pickTestId's order.
      onPick={(row) => onFill(row.testId.number)}
    />
  );
}

/** The sheet's content. Exported for its tests (a portal does not render on the server). */
export function TestIdsSheetBody({
  testIds,
  value,
  onPick,
  onClose,
}: {
  testIds: readonly SandboxTestId[];
  /** What the field holds now: that test ID's row is the selected one. */
  value?: string | null;
  onPick: (row: SandboxTestId) => void;
  onClose: () => void;
}) {
  const t = useText();
  return <TestDataSheetBody sheet={testIdsSheet(testIds, value, t)} onPick={(row) => onPick(row.testId)} onClose={onClose} />;
}
