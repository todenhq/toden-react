import { describe, expect, it } from 'vitest';
import { describeInMonorepo } from '../__tests__/monorepo';
import { VECTORS } from '../__tests__/contact-engine-vectors';
import { defaultText } from '../i18n/translate';
import { engineErrorText, focusCodeField, refusalText } from './contact-engine-copy';

describeInMonorepo('server message precedence: shared vectors', () => {
  it.each(VECTORS.messages.map((row) => [row.name, row] as const))('%s', (_name, row) => {
    expect(refusalText({ key: row.key, serverMessage: row.serverMessage, texts: row.texts, language: row.language, t: defaultText }))
      .toBe(row.text);
  });
});

describe('engine error text', () => {
  it('shows the server message only for the three engine keys', () => {
    const server = 'Some future message.';
    expect(engineErrorText({ key: 'contact.error.engineUnavailable', serverMessage: server, source: 'engine' })).toBe(server);
    expect(engineErrorText({ key: 'contact.error.invalidDestination', serverMessage: server, source: 'legacy' }))
      .toBe(defaultText('contact.error.invalidDestination'));
    expect(engineErrorText({ key: 'contact.error.generic', serverMessage: server, source: 'engine' }))
      .toBe(defaultText('contact.error.generic'));
  });

  it('lets an integrator override win over the server', () => {
    const texts = { en: { 'contact.error.countryNotSupported': 'Ours.' } };
    expect(engineErrorText({ key: 'contact.error.countryNotSupported', serverMessage: 'Core.', source: 'engine' }, { texts }))
      .toBe('Ours.');
  });

  it('is null without an error', () => {
    expect(engineErrorText(null)).toBeNull();
  });
});

describe('a server message that is too short or too long (round 5, decision 11 F5)', () => {
  const key = 'contact.error.engineUnavailable';
  const fallback = defaultText(key);
  const shown = (serverMessage: string) => refusalText({ key, serverMessage, t: defaultText });

  it('is shown from 1 to 200 characters after trimming', () => {
    expect(shown('x')).toBe('x');
    expect(shown('y'.repeat(200))).toBe('y'.repeat(200));
    expect(shown(`  ${'z'.repeat(200)}  `)).toBe('z'.repeat(200));
  });

  it('is shown trimmed: the string that was measured is the string on screen (round 6, M5-SEC6-05)', () => {
    expect(shown(`${'\n'.repeat(5000)}Service busy`)).toBe('Service busy');
    expect(shown('  Service busy \n\n')).toBe('Service busy');
    expect(engineErrorText({ key, serverMessage: `\n\n Try later \n`, source: 'engine' })).toBe('Try later');
  });

  it('gives way to the SDK\'s own copy when empty, blank or over 200 characters', () => {
    expect(shown('')).toBe(fallback);
    expect(shown('   ')).toBe(fallback);
    expect(shown('y'.repeat(201))).toBe(fallback);
    expect(shown(`  ${'z'.repeat(201)}  `)).toBe(fallback);
  });

  it('never limits an integrator\'s own override', () => {
    const texts = { en: { [key]: 'o'.repeat(250) } };
    expect(refusalText({ key, serverMessage: 'Core.', texts, t: defaultText })).toBe('o'.repeat(250));
  });

  it('applies through the engine error text too', () => {
    const long = 'y'.repeat(201);
    expect(engineErrorText({ key, serverMessage: long, source: 'engine' })).toBe(fallback);
  });
});

describe('focusCodeField', () => {
  it('focuses the input found under the given root, never through document', () => {
    let focused = 0;
    const selectors: string[] = [];
    const root = {
      querySelector(selector: string) {
        selectors.push(selector);
        return { focus: () => { focused += 1; } };
      },
    };
    expect(focusCodeField(root)).toBe(true);
    expect([selectors, focused]).toEqual([['input'], 1]);
  });

  it('does nothing without a root or an input', () => {
    expect(focusCodeField(null)).toBe(false);
    expect(focusCodeField({ querySelector: () => null })).toBe(false);
  });

  it('leaves a field disabled by a send in flight alone, and says so', () => {
    let focused = 0;
    const root = { querySelector: () => ({ disabled: true, focus: () => { focused += 1; } }) };
    expect([focusCodeField(root), focused]).toEqual([false, 0]);
  });
});
