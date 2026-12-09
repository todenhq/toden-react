// node:fs / node:path are declared in node-builtins.d.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The desktop window (xl and up): rounded corners and a visible close button.
// Both regressed silently, since the classes compiled and only the cascade or
// a responsive `hidden` decided what showed.
const SRC = join(new URL('..', import.meta.url).pathname);
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

describe('the desktop window', () => {
  it('keeps its rounded corners against the host-isolation rounded-none rule', () => {
    const css = read('globals.css');
    const none = css.indexOf('.verification-root.rounded-none { border-radius: 0; }');
    const restore = css.search(
      /@media \(width >= 80rem\) \{\s*\.verification-root \.xl\\:rounded-2xl, \.verification-root\.xl\\:rounded-2xl \{ border-radius: var\(--verification-radius-window, 1rem\); \}/,
    );
    expect(none).toBeGreaterThan(-1);
    // Same specificity, so it has to come after the rule it overrides.
    expect(restore).toBeGreaterThan(none);
    // The class it restores is the one the dialog actually uses.
    expect(read('components/ui/dialog.tsx')).toContain('rounded-none xl:inset-auto');
    expect(read('components/ui/dialog.tsx')).toContain('xl:rounded-2xl');
  });

  it('shows the close button on every screen size, last in the row', () => {
    const header = read('components/VerificationHeader.tsx');
    const close = header.indexOf("aria-label={t('common.close')}");
    expect(close).toBeGreaterThan(-1);
    const button = header.slice(header.lastIndexOf('<button', close), close);
    expect(button).not.toContain('xl:hidden');
    expect(close).toBeGreaterThan(header.indexOf("aria-label={t(fullscreen ? 'general.header.exitFullscreen' : 'general.header.fullscreen')}"));
  });
});
