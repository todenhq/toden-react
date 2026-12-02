import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// "Choose your ID" on the chip intro's soft surface (2026-12-02, as the mobile
// SDKs): separate cards 12px apart (one card of rows was tried and turned
// down), no border or shadow, the glyph alone at 40px in the brand's colour,
// a heading-weight label, no chevron; the chosen card tinted and ringed.
const step = readFileSync(new URL('./IdTypeStep.tsx', import.meta.url).pathname, 'utf8');

describe('the ID list', () => {
  it('keeps separate cards on the soft surface, apart, with no border or shadow', () => {
    expect(step).toContain('gap-3');
    expect(step).toContain('bg-surface-soft');
    expect(step).not.toMatch(/<Card\b/);
    expect(step).not.toMatch(/\bborder-primary\b|shadow-sm|shadow-md/);
  });

  it('shows the 40px glyph in the brand colour and a heading-weight label, with no chevron', () => {
    expect(step).toContain('className="h-10 w-10 shrink-0 text-primary"');
    expect(step).toContain('text-base font-semibold text-foreground');
    expect(step).not.toMatch(/Chevron/);
  });

  it('tints and rings the chosen card in the brand colour', () => {
    expect(step).toContain('bg-primary/[0.08] shadow-[inset_0_0_0_1.5px_var(--primary)]');
  });
});
