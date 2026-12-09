import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (name: string) => readFileSync(new URL(`./${name}`, import.meta.url).pathname, 'utf8');

// One highlight glides between the header's buttons on hover (2026-12-08),
// instead of each button fading a background of its own.
describe('the header controls capsule', () => {
  const capsule = read('HeaderControls.tsx');

  it('moves one highlight with transform and width, and only glides once it is showing', () => {
    expect(capsule).toContain("mark.glide ? 'transition-[transform,width,opacity] duration-200' : 'transition-opacity duration-150'");
    expect(capsule).toContain('transform: `translateX(${mark.x}px)`');
    expect(capsule).toContain('motion-reduce:transition-none');
  });

  it('follows the mouse only, never a touch', () => {
    expect(capsule).toContain("e.pointerType === 'mouse' && markButton(e.target, false)");
  });

  it('holds the flow header and the phone hand-off screen, whose buttons draw no hover fill of their own', () => {
    for (const file of ['VerificationHeader.tsx', 'DeviceHandoffGate.tsx']) {
      const source = read(file);
      expect(source).toMatch(/<HeaderControls( surface="background")?>/);
      expect(source).not.toContain('hover:bg-muted hover:text-foreground');
    }
    expect(read('LanguageMenu.tsx')).toContain('relative flex h-8 items-center gap-1.5 rounded-full px-2.5 text-muted-foreground hover:text-foreground');
  });

  // The highlight is the surface's own colour: muted on the header, the
  // background on the hand-off screen, where muted matched the capsule's tint.
  it('takes the colour of the surface it sits on', () => {
    expect(capsule).toContain("surface === 'background' ? 'bg-background' : 'bg-muted'");
    expect(read('DeviceHandoffGate.tsx')).toContain('<HeaderControls surface="background">');
    expect(read('VerificationHeader.tsx')).toContain('<HeaderControls>');
  });

  // Keyboard focus is the highlight with a hairline in the capsule's border
  // colour, not the browser's blue outline, and opening a dialog no longer
  // lands on the first header button (2026-12-08).
  it('shows keyboard focus in the capsule, and opens dialogs focused on themselves', () => {
    expect(capsule).toContain("mark.focused && 'ring-1 ring-inset ring-border'");
    for (const file of ['VerificationHeader.tsx', 'DeviceHandoffGate.tsx', 'LanguageMenu.tsx']) {
      expect(read(file)).toContain('hover:text-foreground transition-colors focus-visible:outline-none');
    }
    expect(read('DeviceHandoffGate.tsx')).toContain('onOpenAutoFocus={focusDialogItself}');
    expect(read('VerificationModal.tsx')).toContain('else focusDialogItself(event);');
  });
});
