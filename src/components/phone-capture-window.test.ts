import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// "Use your phone instead" opens a bottom sheet drawn as the phone's "Continue
// on another device" sheet (user, 2026-12-12), inside the window on a computer.

const read = (path: string) => readFileSync(new URL(`./${path}`, import.meta.url).pathname, 'utf8');
const view = read('PhoneCaptureSheet.tsx');
const mobile = read('MobileHandoffSheet.tsx');

describe('the capture step\'s phone sheet', () => {
  it('is a bottom sheet, not a view over the whole window', () => {
    expect(view).toMatch(/<DrawerContent\s+direction="bottom"/);
    expect(view).not.toContain('createPortal');
    expect(view).not.toContain('fixed inset-0');
  });

  it('reads as the phone\'s handoff sheet: the same QR box, code and copy button', () => {
    for (const source of [view, mobile]) {
      expect(source).toContain('flex h-56 w-56 items-center justify-center rounded-2xl border border-border bg-white p-1.5');
      expect(source).toContain('text-[10px] uppercase tracking-widest text-muted-foreground');
      expect(source).toContain('font-heading text-lg font-semibold tracking-[0.22em]');
    }
  });

  it('gives the phone\'s session back when it is dragged away, and cannot be while that is blocked', () => {
    expect(view).toContain('dismissible={!dismissBlocked}');
    // Not while the phone has the flow: the sheet is locked then (lib/phone-capture-sheet.ts).
    expect(view).toContain('onOpenChange={(next) => { if (!next && !locked) void stay(); }}');
  });
});

describe('its title', () => {
  it('is the gate\'s: Continue on your phone', () => {
    expect(view).toContain("t(finished ? 'handoff.completed.title' : 'handoff.gate.title')");
  });
});

describe('the language', () => {
  it('travels to the phone, and a new pick mints a fresh code', () => {
    expect(view).toContain('const language = useFlowLanguage().code;');
    expect(view).toMatch(/handBack, language \}/);
    expect(view).toMatch(/if \(language === firstLanguage\.current\) return;[\s\S]*regenerateHandoff\(\);/);
  });
});
