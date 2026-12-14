import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { SandboxTestId } from '../lib/test-ids';

vi.mock('../i18n', () => ({ useText: () => (key: string) => key }));

import { TestIdsControl, TestIdsSheetBody } from './TestIdsPicker';
import { SheetRow } from './SheetParts';
import { TestDataSheetBody, type TestDataRow } from './TestDataPicker';

const ROWS: SandboxTestId[] = [
  { number: '00000000001', outcome: 'verified', label: 'Verified', tone: 'success' },
  { number: '00000000002', outcome: 'not_found', label: 'Not found', tone: 'warning' },
  { number: 'A00000007', outcome: 'document_expired', label: 'Document expired', tone: 'danger' },
];

const render = (onPick = () => undefined) =>
  renderToStaticMarkup(
    <DialogPrimitive.Root>
      <TestIdsSheetBody testIds={ROWS} onPick={onPick} onClose={() => undefined} />
    </DialogPrimitive.Root>,
  );

/** Every SheetRow the body draws, as elements (a static render cannot click). */
function rowsOf(node: React.ReactNode): React.ReactElement<{ onClick: () => void; label: string }>[] {
  if (!React.isValidElement(node)) return Array.isArray(node) ? node.flatMap(rowsOf) : [];
  const element = node as React.ReactElement<{ children?: React.ReactNode; onClick: () => void; label: string }>;
  if (element.type === SheetRow) return [element];
  return rowsOf(element.props.children);
}

describe('the Test IDs sheet', () => {
  it('opens on the flask, the title and its line, with a close', () => {
    const html = render();
    expect(html).toContain('testIds.title');
    expect(html).toContain('testIds.body');
    expect(html).toContain('common.close');
  });

  it('lists the server rows in order, each with its label and number', () => {
    const html = render();
    expect(html).toContain('role="radiogroup"');
    expect(html.match(/role="radio"/gu)).toHaveLength(3);
    const at = (text: string) => html.indexOf(text);
    expect(at('testIds.outcome.verified')).toBeLessThan(at('testIds.outcome.notFound'));
    expect(at('testIds.outcome.notFound')).toBeLessThan(at('Document expired'));
    for (const row of ROWS) expect(html).toContain(row.number);
    // The numbers are set in tabular monospace.
    expect(html).toContain('font-mono text-sm tabular-nums');
    // Each row is read as its label and number.
    expect(html).toContain('aria-label="testIds.outcome.verified, 00000000001"');
  });

  it('marks the ID in the field as the selected row, and only that one', () => {
    const html = renderToStaticMarkup(
      <DialogPrimitive.Root>
        <TestIdsSheetBody testIds={ROWS} value="000 000 000 02" onPick={() => undefined} onClose={() => undefined} />
      </DialogPrimitive.Root>,
    );
    expect(html.match(/aria-checked="true"/gu)).toHaveLength(1);
    expect(html.match(/aria-checked="false"/gu)).toHaveLength(2);
    const checked = html.slice(html.indexOf('aria-checked="true"'));
    expect(checked).toContain('00000000002');
  });

  it('hands the picked row to its owner', () => {
    const onPick = vi.fn();
    // The wrapper hands the shared sheet its rows; walk the shared sheet's own tree.
    const wrapper = TestIdsSheetBody({ testIds: ROWS, onPick, onClose: () => undefined }) as React.ReactElement<
      React.ComponentProps<typeof TestDataSheetBody<TestDataRow>>
    >;
    const rows = rowsOf(TestDataSheetBody(wrapper.props));
    expect(rows).toHaveLength(3);
    rows[1]!.props.onClick();
    expect(onPick).toHaveBeenCalledWith(ROWS[1]);
  });
});

describe('the Test data control', () => {
  const control = (value?: string) =>
    renderToStaticMarkup(
      <TestIdsControl testIds={ROWS} value={value} field={{ current: null }} onFill={() => undefined} />,
    );

  it('reads Test data with the flask while the field holds no test ID', () => {
    const html = control('');
    expect(html).toContain('testIds.control');
    expect(html).not.toContain('data-test-data-tone');
    expect(html).toContain('text-primary');
  });

  it('keeps the flask and Test data, then the picked outcome\'s icon in its tint', () => {
    const html = control('00000000002');
    expect(html).toContain('data-test-data-tone="warning"');
    expect(html).toContain('text-primary');
    expect(html.indexOf('testIds.control')).toBeLessThan(html.indexOf('data-test-data-mark'));
    expect(html).toContain('text-amber-600');
    expect(html).toContain('aria-label="testIds.control, testIds.outcome.notFound"');
  });
});
