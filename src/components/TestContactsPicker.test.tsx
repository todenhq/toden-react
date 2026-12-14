import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import type { TestContact } from '../lib/test-contacts';

vi.mock('../i18n', () => ({ useText: () => (key: string) => key }));

import { TestContactsControl, TestContactsSheetBody, testContactsSheet } from './TestContactsPicker';
import { TestDataSheetBody } from './TestDataPicker';
import { SheetRow } from './SheetParts';

// Synthetic test numbers and example.com addresses only.
const PHONE: TestContact[] = [
  { value: '+2348021234100', channel: 'phone', country: 'NG', outcome: 'verified', label: 'Verifies first time', tone: 'success' },
  { value: '+2348021234101', channel: 'phone', country: 'NG', outcome: 'whatsapp_undeliverable', label: 'WhatsApp fails, then text message', tone: 'warning' },
  { value: '+2348021234102', channel: 'phone', country: 'NG', outcome: 'sms_fallback_refused', label: 'WhatsApp and text message fail', tone: 'danger' },
];
const EMAIL: TestContact[] = [
  { value: 'verified@example.com', channel: 'email', country: null, outcome: 'verified', label: 'Verifies first time', tone: 'success' },
  { value: 'bounces@example.com', channel: 'email', country: null, outcome: 'undeliverable', label: 'Bounces', tone: 'danger' },
  { value: 'later@example.com', channel: 'email', country: null, outcome: 'greylisted', label: 'Arrives late', tone: 'warning' },
];

const sheet = (channel: 'phone' | 'email', rows: TestContact[], value?: string) =>
  renderToStaticMarkup(
    <DialogPrimitive.Root>
      <TestContactsSheetBody channel={channel} testContacts={rows} value={value} onPick={() => undefined} onClose={() => undefined} />
    </DialogPrimitive.Root>,
  );

function rowsOf(node: React.ReactNode): React.ReactElement<{ onClick: () => void; label: string }>[] {
  if (!React.isValidElement(node)) return Array.isArray(node) ? node.flatMap(rowsOf) : [];
  const element = node as React.ReactElement<{ children?: React.ReactNode; onClick: () => void; label: string }>;
  if (element.type === SheetRow) return [element];
  return rowsOf(element.props.children);
}

describe('the Test numbers sheet', () => {
  it('opens on the flask, its title and line, with a close', () => {
    const html = sheet('phone', PHONE);
    expect(html).toContain('testContacts.phone.title');
    expect(html).toContain('testContacts.body');
    expect(html).toContain('common.close');
  });

  it('lists each number in international format at the end, in tabular monospace, with its outcome', () => {
    const html = sheet('phone', PHONE);
    expect(html).toContain('role="radiogroup"');
    expect(html.match(/role="radio"/gu)).toHaveLength(3);
    const at = (text: string) => html.indexOf(text);
    expect(at('testContacts.phone.outcome.verified')).toBeLessThan(at('testContacts.phone.outcome.whatsappUndeliverable'));
    expect(at('testContacts.phone.outcome.whatsappUndeliverable')).toBeLessThan(at('testContacts.phone.outcome.smsFallbackRefused'));
    expect(html).toContain('+234 802 123 4100');
    expect(html).toContain('font-mono text-sm tabular-nums');
    expect(html).toContain('aria-label="testContacts.phone.outcome.verified, +234 802 123 4100"');
    // The tone tints, as the ID rows draw them.
    expect(html).toContain('text-amber-600');
  });

  it('selects the number in the field, and only that one', () => {
    const html = sheet('phone', PHONE, '+2348021234101');
    expect(html.match(/aria-checked="true"/gu)).toHaveLength(1);
    expect(html.slice(html.indexOf('aria-checked="true"'))).toContain('+234 802 123 4101');
  });
});

describe('the Test emails sheet', () => {
  it('shows each address under its outcome, not at the end', () => {
    const html = sheet('email', EMAIL);
    expect(html).toContain('testContacts.email.title');
    expect(html).toContain('testContacts.email.outcome.undeliverable');
    expect(html).not.toContain('font-mono');
    expect(html.indexOf('testContacts.email.outcome.verified')).toBeLessThan(html.indexOf('verified@example.com'));
    expect(html).toContain('aria-label="testContacts.email.outcome.undeliverable, bounces@example.com"');
  });

  it("falls back to the server's label for an outcome it has no text for", () => {
    expect(sheet('email', EMAIL)).toContain('Arrives late');
  });

  it('selects the address in the field whatever its case', () => {
    const html = sheet('email', EMAIL, 'Bounces@Example.com');
    expect(html.match(/aria-checked="true"/gu)).toHaveLength(1);
    expect(html.slice(html.indexOf('aria-checked="true"'))).toContain('bounces@example.com');
  });

  it('hands the picked contact to its owner', () => {
    const onPick = vi.fn();
    const t = (key: string) => key;
    const body = TestDataSheetBody({ sheet: testContactsSheet('email', EMAIL, null, t), onPick: (row) => onPick(row.contact), onClose: () => undefined });
    const rows = rowsOf(body);
    expect(rows).toHaveLength(3);
    rows[1]!.props.onClick();
    expect(onPick).toHaveBeenCalledWith(EMAIL[1]);
  });
});

describe('the Test data control on the phone and email fields', () => {
  const control = (channel: 'phone' | 'email', rows: TestContact[], value?: string) =>
    renderToStaticMarkup(
      <TestContactsControl channel={channel} testContacts={rows} value={value} field={{ current: null }} onFill={() => undefined} />,
    );

  it('reads Test data with the flask while the field holds no test value', () => {
    const html = control('phone', PHONE, '+2348031111111');
    expect(html).toContain('testContacts.control');
    expect(html).toContain('data-testid="test-contacts-control-phone"');
    expect(html).not.toContain('data-test-data-tone');
  });

  it("adds the picked outcome's icon and speaks it with the control's name", () => {
    const phone = control('phone', PHONE, '+2348021234102');
    expect(phone).toContain('data-test-data-tone="danger"');
    expect(phone).toContain('aria-label="testContacts.control, testContacts.phone.outcome.smsFallbackRefused"');
    const email = control('email', EMAIL, 'verified@example.com');
    expect(email).toContain('data-test-data-tone="success"');
    expect(email).toContain('aria-label="testContacts.control, testContacts.email.outcome.verified"');
  });
});
