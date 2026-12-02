import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { WrongCountryReminder, WrongCountrySheetBody, type WrongCountryOptions } from './WrongCountrySheet';
import { DEFAULT_TEXTS } from '../i18n/catalogue';
import { flagAccentOf } from '../components/CountryFlag';

// A document from another country, as a sheet over the review (user request
// 2026-12-01). Pinned on the rendered content (a portal does not render on the
// server) and on the source where the sheet's ways of closing are one line.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

const base: WrongCountryOptions = {
  issuer: 'GH',
  picked: 'NG',
  idType: 'passport',
  issuerOffered: true,
  uploadOnly: false,
  isBusy: false,
  onSwitchCountry: vi.fn(),
  onScanAnother: vi.fn(),
  onChangeCountry: vi.fn(),
};

const body = (over: Partial<WrongCountryOptions> = {}, shape: 'sheet' | 'dialog' = 'sheet') =>
  renderToStaticMarkup(
    <DialogPrimitive.Root open>
      <WrongCountrySheetBody shape={shape} {...base} {...over} />
    </DialogPrimitive.Root>,
  );

/** The data-wrong-country markers in the order they render. */
const parts = (html: string) => [...html.matchAll(/data-wrong-country="([a-z-]+)"/g)].map((m) => m[1]);

describe('the sheet', () => {
  it('leads with the document country, says what to do, compares, then offers the switch', () => {
    const html = body();
    expect(parts(html)).toEqual(['hero-flag', 'comparison', 'swap', 'switch', 'scan', 'choose']);
    expect(html).toContain('This passport is from Ghana');
    expect(html).toContain('Switch to Ghana to continue with this passport.');
    expect(html).not.toContain('photos are kept');
  });

  it('draws the hero flag at 72px, ringed', () => {
    expect(body()).toMatch(/h-\[72px\] w-\[72px\] border-\[5px\]/);
  });

  it('captions both halves of the comparison', () => {
    const html = body();
    expect(html).toMatch(/<dt[^>]*>You chose<\/dt><dd[^>]*>Nigeria<\/dd>/);
    expect(html).toMatch(/<dt[^>]*>Your passport<\/dt><dd[^>]*>Ghana<\/dd>/);
  });

  it('stacks each half as a centred column: the 36px flag, the caption, then the name on up to two lines', () => {
    const html = body({ issuer: 'CF' });
    expect(html.match(/h-9 w-9 border-\[3px\]/g)?.length).toBe(2);
    expect(html.match(/<dt class="mt-2 text-center text-xs[^"]*text-muted-foreground"/g)?.length).toBe(2);
    expect(html).toMatch(/<dd class="line-clamp-2 [^"]*text-center text-sm font-medium[^"]*"[^>]*>Central African Republic<\/dd>/);
    expect(html).not.toMatch(/<dd class="[^"]*truncate/);
  });

  it('puts a 32px swap circle between the countries, centred on the flags', () => {
    const html = body();
    const swap = html.match(/<span aria-hidden="true" data-wrong-country="swap" class="([^"]*)">(.*?)<\/span>/);
    expect(swap?.[1]).toContain('mt-0.5');
    expect(swap?.[1]).toContain('self-start');
    expect(swap?.[1]).toContain('h-8 w-8');
    // A 0px track it overhangs by 16px each way, so the names keep the width.
    expect(swap?.[1]).toContain('-mx-4');
    expect(html).toContain('grid-cols-[minmax(0,1fr)_0px_minmax(0,1fr)]');
    expect(swap?.[2]).toMatch(/<svg[^>]*class="[^"]*h-4 w-4 text-muted-foreground/);
    expect(swap?.[2]).toContain('data-icon="SwapHorizontal"');
    expect(html).not.toContain('data-icon="ArrowRight"');
    expect(html).not.toContain('h-3.5 w-3.5');
  });

  it('labels the actions short, the switch primary, each country by its flag', () => {
    const html = body();
    expect(html).toMatch(/<button class="[^"]*bg-primary [^"]*" data-wrong-country="switch"[^>]*>.*Switch to Ghana<\/span><\/button>/);
    expect(html).toMatch(/data-wrong-country="scan"[^>]*>.*<\/span>Scan another document<\/button>/);
    expect(html).toMatch(/data-wrong-country="choose"[^>]*>Choose another country</);
    expect(html).not.toMatch(/a document from/);
    expect(html.match(/min-h-12|h-12 w-full/g)?.length).toBe(3);
    expect(html).not.toMatch(/<button[^>]*truncate/);
  });

  it('leads the switch with the document country and the scan with the chosen one, as 24px ringed marks', () => {
    const html = body();
    const button = (name: string) => html.match(new RegExp(`data-wrong-country="${name}"[^>]*>(.*?)</button>`))?.[1] ?? '';
    // Ghana's accent and Nigeria's, at 55% (8c), as a 2px ring round a 24px flag.
    const ghana = flagAccentOf('GH');
    const nigeria = flagAccentOf('NG');
    expect(ghana && nigeria).toBeTruthy();
    expect(button('switch')).toMatch(/^<span class="[^"]*h-6 w-6 border-2" style="border-color:#[0-9a-f]{6}8c">/i);
    expect(button('switch').toLowerCase()).toContain(`border-color:${ghana}8c`.toLowerCase());
    expect(button('scan')).toMatch(/^<span class="[^"]*h-6 w-6 border-2"/);
    expect(button('scan').toLowerCase()).toContain(`border-color:${nigeria}8c`.toLowerCase());
  });

  it('lets only a long switch label wrap, never cut', () => {
    const html = body({ issuer: 'CF' });
    expect(html).toMatch(/class="[^"]*h-auto min-h-12 [^"]*whitespace-normal[^"]*" data-wrong-country="switch"/);
    expect(html).toContain('Switch to Central African Republic');
    expect(html).toMatch(/class="[^"]*h-12 w-full gap-2" data-wrong-country="scan"/);
    expect(html).toMatch(/class="[^"]*whitespace-nowrap[^"]*" data-wrong-country="scan"/);
  });

  it('makes scanning the primary action when the switch is not offered', () => {
    const html = body({ onSwitchCountry: undefined, issuer: 'ZA', issuerOffered: false });
    expect(parts(html)).toEqual(['hero-flag', 'comparison', 'swap', 'scan', 'choose']);
    expect(html).toContain("South Africa isn&#x27;t offered in this verification. Use a document issued in Nigeria.");
    expect(html).toMatch(/<button class="[^"]*bg-primary [^"]*" data-wrong-country="scan"/);
    expect(html).toMatch(/<button class="[^"]*hover:bg-accent[^"]*" data-wrong-country="choose"/);
  });

  it('says upload, not scan, for photos picked from the device', () => {
    expect(body({ uploadOnly: true })).toMatch(/data-wrong-country="scan"[^>]*>.*<\/span>Upload another document<\/button>/);
  });

  it('shows a globe and no comparison when the server names no issuer', () => {
    const html = body({ issuer: null, onSwitchCountry: undefined });
    expect(parts(html)).toEqual(['hero-globe', 'scan', 'choose']);
    expect(html).toContain('This document isn&#x27;t from Nigeria');
    expect(html).toContain('Use a document issued in Nigeria, or choose another country.');
  });

  it('only scans when the country cannot change', () => {
    const html = body({ issuer: null, onSwitchCountry: undefined, onChangeCountry: undefined });
    expect(parts(html)).toEqual(['hero-globe', 'scan']);
    expect(html).toContain('Use a document issued in Nigeria.');
  });

  it('holds every action while the photos upload', () => {
    expect(body({ isBusy: true }).match(/disabled=""/g)?.length).toBe(3);
  });
});

describe('the reminder left in place of Continue', () => {
  const reminder = (over: Partial<WrongCountryOptions> = {}) =>
    renderToStaticMarkup(<WrongCountryReminder {...base} {...over} onSeeOptions={vi.fn()} />);

  it('repeats the title beside the flag, with See options', () => {
    const html = reminder();
    expect(html).toContain('This passport is from Ghana');
    expect(html).toMatch(/<button type="button" data-wrong-country="see-options"[^>]*>See options<\/button>/);
    expect(html).toContain('line-clamp-2');
    expect(html).toContain('min-h-11');
    expect(html).toContain('focus-visible:ring-2');
  });

  it('shows a globe when the country is not named', () => {
    const html = reminder({ issuer: null, onSwitchCountry: undefined });
    expect(html).toContain('This document isn&#x27;t from Nigeria');
    expect(html).toContain('bg-primary/10');
  });
});

describe('opening and closing', () => {
  const sheet = read('steps/WrongCountrySheet.tsx');
  const warning = read('steps/DocumentCaptureWarning.tsx');

  it('is the house drawer on a phone and the window dialog on a desktop, as a labelled dialog', () => {
    expect(sheet).toContain('const desktop = useDesktopPointer();');
    expect(sheet).toContain('<WindowDialog');
    expect(sheet).toContain('<DrawerContent');
    expect(sheet.match(/role='dialog'/g)?.length).toBe(2);
    // The title is the dialog's own Title, which labels it.
    expect(sheet).toContain('const Title = shape === "dialog" ? DialogPrimitive.Title : DrawerTitle;');
  });

  it('takes the focus to the first action and gives it back to See options', () => {
    expect(sheet.match(/onOpenAutoFocus=\{focusFirstAction\}/g)?.length).toBe(2);
    expect(sheet.match(/onCloseAutoFocus=\{returnFocus\}/g)?.length).toBe(2);
    expect(sheet).toContain('if (!actedRef.current) returnFocusRef.current?.focus();');
    expect(warning).toContain('returnFocusRef={seeOptionsRef}');
  });

  it('closes before each action runs', () => {
    expect(sheet).toMatch(/const act = \(handler: \(\) => void\) => \(\) => \{\s+actedRef\.current = true;\s+onDismiss\(\);\s+handler\(\);/);
  });

  it('opens again for each new answer of the check, and from See options', () => {
    expect(warning).toContain('captureFooter(problems, dismissedFor === problems)');
    expect(warning).toContain('onDismiss={() => setDismissedFor(problems)}');
    expect(warning).toContain('onSeeOptions={() => setDismissedFor(null)}');
  });

  it('arrives at once with reduced motion', () => {
    expect(sheet).toContain('motion-reduce:[transition-duration:1ms]!');
  });
});

describe('its texts', () => {
  it('are in the catalogue', () => {
    expect(DEFAULT_TEXTS['uploadDocument.check.youChose']).toBe('You chose');
    expect(DEFAULT_TEXTS['uploadDocument.check.yourDoc']).toBe('Your {doc}');
    expect(DEFAULT_TEXTS['uploadDocument.check.seeOptions']).toBe('See options');
    expect(DEFAULT_TEXTS['uploadDocument.check.issuedIn.switchBody']).toBe('Switch to {country} to continue with this {doc}.');
    expect(DEFAULT_TEXTS['uploadDocument.check.scanFrom']).toBe('Scan another document');
    expect(DEFAULT_TEXTS['uploadDocument.check.uploadFrom']).toBe('Upload another document');
  });
});
