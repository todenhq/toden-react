'use client';

import React from 'react';
import { TestDataControl, TestDataSheetBody, type TestDataRow, type TestDataSheetContent } from './TestDataPicker';
import {
  TEST_CONTACT_TITLE_KEYS,
  selectedTestContact,
  testContactLabel,
  testContactShownValue,
  type TestContact,
  type TestContactChannel,
} from '../lib/test-contacts';
import { useText } from '../i18n';

// The tester's "Test data" control at the end of the phone or email field's
// label row (lib/test-contacts.ts), and its "Test numbers" / "Test emails"
// sheet: the shared test data picker (TestDataPicker) with one row per
// delivery outcome. A number shows at the end in international format, as the
// ID rows show theirs; an address is too long for the end, so it shows under
// the outcome. Picking a row fills the field, closes the sheet and puts focus
// back in the field; nothing is sent.

type TestContactRow = TestDataRow & { contact: TestContact };

const rowKey = (row: TestContact) => `${row.outcome}-${row.value}`;

/** PURE. The sheet's content for a list of test contacts and the field's value. */
export function testContactsSheet(
  channel: TestContactChannel,
  testContacts: readonly TestContact[],
  value: string | null | undefined,
  t: (key: string) => string,
): TestDataSheetContent<TestContactRow> {
  const current = selectedTestContact(testContacts, value);
  return {
    title: t(TEST_CONTACT_TITLE_KEYS[channel]),
    body: t('testContacts.body'),
    rows: testContacts.map((contact) => ({
      key: rowKey(contact),
      tone: contact.tone,
      label: testContactLabel(contact, t),
      value: testContactShownValue(contact),
      contact,
    })),
    selectedKey: current ? rowKey(current) : null,
    valuePlacement: channel === 'email' ? 'caption' : 'trailing',
  };
}

export function TestContactsControl({
  channel,
  testContacts,
  onFill,
  field,
  value,
}: {
  channel: TestContactChannel;
  /** The server's rows, already known to be offered (lib/test-contacts.ts testContactsControlShown). */
  testContacts: readonly TestContact[];
  /** Puts the picked contact in the field (phone: its country and number). */
  onFill: (row: TestContact) => void;
  /** The field, to take focus back once the sheet closes. */
  field: React.RefObject<HTMLElement | null>;
  /** What the field holds now (phone: E.164): its row shows selected. */
  value?: string | null;
}) {
  const t = useText();
  return (
    <TestDataControl
      controlLabel={t('testContacts.control')}
      sheet={testContactsSheet(channel, testContacts, value, t)}
      field={field}
      testId={`test-contacts-control-${channel}`}
      onPick={(row) => onFill(row.contact)}
    />
  );
}

/** The sheet's content. Exported for its tests (a portal does not render on the server). */
export function TestContactsSheetBody({
  channel,
  testContacts,
  value,
  onPick,
  onClose,
}: {
  channel: TestContactChannel;
  testContacts: readonly TestContact[];
  value?: string | null;
  onPick: (row: TestContact) => void;
  onClose: () => void;
}) {
  const t = useText();
  return (
    <TestDataSheetBody
      sheet={testContactsSheet(channel, testContacts, value, t)}
      onPick={(row) => onPick(row.contact)}
      onClose={onClose}
    />
  );
}
