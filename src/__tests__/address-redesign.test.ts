// node:fs / node:path are declared in node-builtins.d.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { ADDRESS_INTRO_ENTRIES } from '../i18n/groups/address-intro';

// The address intro and the success screen's address check, drawn as the
// chip intro is (2026-12-02, as the mobile SDKs).

const SRC = join(new URL('..', import.meta.url).pathname);
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

describe('the address intro', () => {
  const intro = read('steps/address/AddressIntroGate.tsx');

  it('opens with the map pin in soft rings and the larger left-aligned title', () => {
    expect(intro).toContain('<SheetHero icon={MapPinCheck}');
    expect(intro).toContain('font-heading text-2xl font-semibold');
  });

  it('lists its three steps as one numbered grouped card, with no eyebrow pill or stage labels', () => {
    expect(intro).toContain('<SheetReasons reasons={stepsFor(background, t)} numbered />');
    expect(intro).not.toContain("t('address.intro.badge')");
    expect(intro).not.toMatch(/address\.intro\.step\d\.stage/);
    expect(intro).not.toContain('uppercase');
  });

  // The intro had no way back (user, 2026-12-02): the header's arrow, no title.
  it('has the header back arrow, wired to the step under it', () => {
    expect(intro).toContain('<StepHeader title="" onBack={onBack} />');
    expect(read('steps/address/AddressSearchStep.tsx')).toContain("() => flow.goBack('address-search')");
    expect(read('steps/AddressCollectionStep.tsx')).toMatch(/useAddressIntroGate\('address-collection', flow\.firstCaptureStep, \(\) =>\s*flow\.goBack\('address-collection'\)/);
    expect(read('components/StepHeader.tsx')).toContain('{title || country ? (');
  });

  it('comes in one block after another', () => {
    expect(intro.match(/stagger\(\d\)/g)?.length).toBeGreaterThanOrEqual(4);
  });

  it('keeps the retired texts in the catalogue, labelled retired', () => {
    for (const key of ['address.intro.badge', 'address.intro.step1.stage', 'address.intro.step2.stage', 'address.intro.step3.stage']) {
      const entry = ADDRESS_INTRO_ENTRIES.find((e) => e.key === key);
      expect(entry?.label, key).toMatch(/\(retired\)$/);
    }
  });
});

describe('the disclosures', () => {
  const disclosures = read('steps/address/IntroDisclosures.tsx');

  it('sit on the soft card, a round tinted tile per row, no border', () => {
    expect(disclosures).toContain('divide-y divide-border overflow-hidden rounded-2xl bg-surface-soft');
    expect(disclosures).toContain('<SheetTile icon={Icon} />');
    expect(disclosures).not.toContain('border-border/60');
  });
});

describe('the address check on the success screen', () => {
  const block = read('steps/presence-expectations.tsx');

  it('leads with a live dot and a sentence-case label, then a title', () => {
    expect(block).toContain('animate-ping');
    expect(block).not.toContain('uppercase');
    expect(block).toContain("text-base font-semibold text-foreground\">{t('address.presence.title')}");
  });

  it('shows its steps as the grouped card, a stage above each title, the first done', () => {
    expect(block).toContain('<SheetReasons reasons={steps(t)} />');
    expect(block.match(/stage: t\('address\.presence\.step\d\.stage'\)/g)?.length).toBe(3);
    expect(block).toMatch(/done: true/);
  });
});
