// node:fs / node:path are declared in node-builtins.d.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { AddressDirectionsField } from '../components/AddressDirectionsField';
import { FieldLabel } from '../components/ui/field';
import { DEFAULT_TEXTS } from '../i18n/catalogue';
import { KeyPersonEmailField } from '../steps/KeyPersonEmailField';
import { QuestionField } from '../steps/QuestionnaireFields';
import { Field as AddressField } from '../steps/address/DetailsSheetFields';
import type { QuestionnaireField } from '../types/config';

// One label convention on every input in the SDK (user decision 2026-12-11,
// first set on the business details step on 2026-12-10): a required field has
// a plain label and its control is aria-required; an optional one carries the
// "Optional" tag inside its label. Never an asterisk, never an "(optional)"
// suffix or a muted "optional" word.

const SRC = join(new URL('..', import.meta.url).pathname);
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

/** Every screen source: .tsx outside the tests, the texts and the generated CSS. */
const SCREENS = readdirSync(SRC, { recursive: true }).filter(
  (rel) => rel.endsWith('.tsx') && !/\.test\.tsx$/.test(rel) && !rel.startsWith('i18n/') && !rel.startsWith('generated/'),
);

const PILL = /<span class="ms-2 inline-flex[^"]*">Optional<\/span>/;

const labelOf = (html: string, id: string) =>
  new RegExp(`<label[^>]*for="${id}"[^>]*>(.*?)</label>`).exec(html)?.[1] ?? '';
const controlOf = (html: string, tag: string, id: string) =>
  new RegExp(`<${tag}[^>]*id="${id}"[^>]*>`).exec(html)?.[0] ?? '';

describe('form labels across the SDK (source scan)', () => {
  it('finds the screens', () => {
    expect(SCREENS.length).toBeGreaterThan(50);
    expect(SCREENS).toContain('steps/QuestionnaireFields.tsx');
  });

  const ASTERISK = /text-destructive[^"]*">\s*\*|>\s?\*\s?<|\{['"]\s?\*['"]\}/;

  it('would catch the old markers', () => {
    expect('<span className="text-destructive"> *</span>').toMatch(ASTERISK);
    expect('<span aria-hidden className="text-destructive">*</span>').toMatch(ASTERISK);
    expect('<span className="ms-0.5 text-destructive">*</span>').toMatch(ASTERISK);
  });

  it('carry no asterisk marker', () => {
    expect(SCREENS.filter((rel) => ASTERISK.test(read(rel)))).toEqual([]);
  });

  it('use no "(optional)" text in place of the tag', () => {
    const suffixed = SCREENS.filter((rel) =>
      /keyPeople\.form\.optional|email\.optionalPerson|directions(\.business)?\.optional|photo\.hint\.optional|\(optional\)/.test(
        read(rel),
      ),
    );
    expect(suffixed).toEqual([]);
  });

  it('give every tag a text whose English is exactly "Optional"', () => {
    const keys = new Set<string>();
    for (const rel of SCREENS) {
      const source = read(rel);
      for (const m of source.matchAll(/<OptionalTag>\{t\('([^']+)'\)\}/g)) keys.add(m[1]);
      for (const m of source.matchAll(/optional=\{[^}]*?t\('([^']+)'\)/g)) keys.add(m[1]);
    }
    expect(keys.size).toBeGreaterThan(0);
    for (const key of keys) expect(DEFAULT_TEXTS[key], key).toBe('Optional');
  });
});

describe('form labels as rendered', () => {
  it('draw the label as a flex row with the tag inside it', () => {
    const html = renderToStaticMarkup(
      <FieldLabel htmlFor="x" optional="Optional">
        Name
      </FieldLabel>,
    );
    expect(html).toMatch(/^<label class="[^"]*flex flex-wrap items-center[^"]*" for="x">Name<span/);
    expect(html).toMatch(PILL);
  });

  const question = (required: boolean): QuestionnaireField =>
    ({ key: 'source', label: 'Source of funds', type: 'text', required }) as QuestionnaireField;

  it('questionnaire: plain and aria-required when required, the tag when optional', () => {
    const req = renderToStaticMarkup(<QuestionField field={question(true)} value={undefined} onChange={() => undefined} />);
    expect(labelOf(req, 'kyc-q-source')).toBe('Source of funds');
    expect(controlOf(req, 'input', 'kyc-q-source')).toContain('aria-required="true"');

    const opt = renderToStaticMarkup(<QuestionField field={question(false)} value={undefined} onChange={() => undefined} />);
    expect(labelOf(opt, 'kyc-q-source')).toMatch(PILL);
    expect(controlOf(opt, 'input', 'kyc-q-source')).not.toContain('aria-required');
  });

  it('address details: the same on the sheet fields and the directions', () => {
    const field = (required: boolean) =>
      renderToStaticMarkup(
        <AddressField id="address-city" label="City" value="" maxLength={80} required={required} onChange={() => undefined} />,
      );
    expect(labelOf(field(true), 'address-city')).toBe('City');
    expect(controlOf(field(true), 'input', 'address-city')).toContain('aria-required="true"');
    expect(labelOf(field(false), 'address-city')).toMatch(PILL);

    const directions = (required: boolean) =>
      renderToStaticMarkup(<AddressDirectionsField required={required} value="" onChange={() => undefined} />);
    expect(labelOf(directions(true), 'address-directions')).toBe('Directions to this address');
    expect(controlOf(directions(true), 'textarea', 'address-directions')).toContain('aria-required="true"');
    expect(labelOf(directions(false), 'address-directions')).toMatch(/^Directions to this address<span class="ms-2/);
    expect(labelOf(directions(false), 'address-directions')).not.toContain('(optional)');
  });

  it('key people email: plain when a link is sent, the tag otherwise', () => {
    const email = (needsEmail: boolean) =>
      renderToStaticMarkup(
        <KeyPersonEmailField value="" corp={false} needsEmail={needsEmail} invalid={false} onChange={() => undefined} />,
      );
    expect(labelOf(email(true), 'kp-sheet-email')).toBe('Email');
    expect(controlOf(email(true), 'input', 'kp-sheet-email')).toContain('aria-required="true"');
    expect(labelOf(email(false), 'kp-sheet-email')).toMatch(PILL);
    expect(email(false)).toContain('Used to send their verification link.');
  });
});
