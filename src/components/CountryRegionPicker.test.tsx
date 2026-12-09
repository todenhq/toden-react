import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { CountryRegionPicker } from './CountryRegionPicker';

// A country row is a primary control on a phone: it has to be big enough for a
// thumb to land on the row it aimed at. A 44px ringed flag inside 16px of padding
// makes a 76px row, the same on React Native and Flutter.

function rows(html: string): string[] {
  return html.match(/<button[^>]*>[\s\S]*?<\/button>/g) ?? [];
}

describe('a country row', () => {
  const html = renderToStaticMarkup(
    <CountryRegionPicker countries={['NG', 'GH', 'FR']} selected={null} suggested={['GH']} onPick={() => undefined} />,
  );

  it('draws every country, the pinned one included, as the same big row', () => {
    const drawn = rows(html);
    expect(drawn).toHaveLength(3);
    for (const row of drawn) {
      expect(row).toMatch(/class="[^"]*\bp-4\b/);
      expect(row).toMatch(/class="[^"]*\bgap-4\b/);
    }
  });

  it('gives each row a 44px flag ringed in its own colour (2026-12-01)', () => {
    for (const row of rows(html)) {
      expect(row).toMatch(/class="[^"]*\bh-11\b[^"]*\bw-11\b[^"]*\bborder-4\b/);
      expect(row).toMatch(/border-color:#[0-9a-f]{6}8c/i);
    }
  });
});
