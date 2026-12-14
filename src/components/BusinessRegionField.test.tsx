import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { BusinessRegionField } from './BusinessRegionField';

// The state or region field explains itself: an info icon after the label
// names the tooltip that says why a region is asked (FieldInfoTip.tsx).

const HINT =
  'Companies here are registered by state or region, not nationally. Choose the one your company was registered in so we check the right register.';

describe('BusinessRegionField', () => {
  const html = renderToStaticMarkup(
    <BusinessRegionField
      country="US"
      regions={[{ code: 'US-DE', name: 'Delaware' }]}
      region=""
      onRegion={() => undefined}
    />,
  );

  it('has an info button whose description is the hint', () => {
    const described = /<button[^>]*aria-describedby="([^"]+)"[^>]*aria-label="State or region of registration"|<button[^>]*aria-label="State or region of registration"[^>]*aria-describedby="([^"]+)"/.exec(html);
    expect(described).not.toBeNull();
    const id = described![1] ?? described![2];
    const tip = new RegExp(`<span id="${id.replace(/[:]/g, '\\$&')}" role="tooltip"[^>]*>([^<]*)</span>`).exec(html);
    expect(tip?.[1]).toBe(HINT);
  });

  it('keeps the tip out of sight until the icon is hovered, focused or tapped', () => {
    expect(html).toMatch(/role="tooltip" hidden=""/);
    expect(html).toContain('aria-expanded="false"');
  });

  it('shows nothing for a single register', () => {
    expect(
      renderToStaticMarkup(<BusinessRegionField country="NG" regions={[]} region="" onRegion={() => undefined} />),
    ).toBe('');
  });
});
