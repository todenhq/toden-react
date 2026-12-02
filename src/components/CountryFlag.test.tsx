import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { FlagMark, flagAccentOf } from './CountryFlag';

// The ringed flag (FlagMark): the flag fills the circle and a ring in the
// flag's own accent at 55% runs round it, at each size the SDK draws.

const mark = (code: string | null, size?: Parameters<typeof FlagMark>[0]['size']) =>
  renderToStaticMarkup(<FlagMark code={code} size={size} />);

describe('FlagMark', () => {
  it('draws 24px with a 2px ring at xs, for a button label', () => {
    const html = mark('GH', 'xs');
    expect(html).toMatch(/^<span class="[^"]*rounded-full h-6 w-6 border-2"/);
    expect(html.toLowerCase()).toContain(`border-color:${flagAccentOf('GH')!.toLowerCase()}8c`);
    expect(html).toContain('h-full w-full');
  });

  it('draws 36px with a 3px ring at ms, for the comparison of two countries', () => {
    expect(mark('NG', 'ms')).toMatch(/^<span class="[^"]*h-9 w-9 border-\[3px\]"/);
  });

  it('keeps the other sizes', () => {
    expect(mark('NG', 'lg')).toContain('h-[72px] w-[72px] border-[5px]');
    expect(mark('NG')).toContain('h-11 w-11 border-4');
    expect(mark('NG', 'sm')).toContain('h-8 w-8 border-[3px]');
  });

  it("rings a flag with no accent in the organisation's colour", () => {
    // ZZ: a code the server could send that has no flag, so no accent.
    expect(flagAccentOf('ZZ')).toBeNull();
    const html = mark('ZZ', 'xs');
    expect(html).toContain('border-primary/55');
    expect(html).not.toContain('style=');
  });

  it('draws nothing without a code', () => {
    expect(mark(null, 'xs')).toBe('');
  });
});
