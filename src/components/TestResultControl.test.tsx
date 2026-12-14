import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { TestOutcome } from '../lib/test-result';

const opener: { control: { pick: TestOutcome | null } | null } = { control: null };

vi.mock('../i18n', () => ({ useText: () => (key: string, vars?: Record<string, string>) => (vars ? `${key}:${JSON.stringify(vars)}` : key) }));
vi.mock('./TestResultSheetHost', () => ({
  useTestResultSheet: () => ({ ask: () => undefined, change: () => undefined, control: opener.control }),
}));

import { TestResultControl } from './TestResultControl';

const control = () => renderToStaticMarkup(<TestResultControl />);

describe("the header's tester control", () => {
  it('draws nothing while the host does not show it', () => {
    opener.control = null;
    expect(control()).toBe('');
  });

  it('is an h-8 icon button named for the change and the current result', () => {
    opener.control = { pick: 'review' };
    const html = control();
    expect(html).toMatch(/<button[^>]*aria-haspopup="dialog"/);
    expect(html).toContain('h-8 w-8');
    expect(html).toContain('aria-label="testResult.change:{&quot;result&quot;:&quot;testResult.option.review&quot;}"');
  });

  it.each([
    ['approved', 'success', 'text-emerald-600'],
    ['review', 'warning', 'text-amber-600'],
    ['declined', 'error', 'text-red-600'],
    [null, 'neutral', 'text-muted-foreground'],
  ] as const)('tints its dot for %s', (pick, tone, tint) => {
    opener.control = { pick };
    const html = control();
    expect(html).toContain(`data-tone="${tone}"`);
    expect(html).toMatch(new RegExp(`bg-current[^"]*${tint}`));
  });
});
