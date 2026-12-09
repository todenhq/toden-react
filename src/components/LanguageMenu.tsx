'use client';

import { memo, useMemo, useRef, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { Drawer, DrawerContent, SheetHeader } from './ui/drawer';
import { usePickerSheet } from './PickerSurface';
import { DropdownSurface } from './DropdownSurface';
import { Check, Globe, Search } from './icons';
import { cn } from '../lib/utils';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../i18n/languages.g';
import { loadLanguagePack } from '../i18n/language-pack';
import { useFlowLanguage, useLanguageChoice } from '../i18n/useFlowLanguage';
import { useText } from '../i18n/useText';
import { filterLanguages, languageBadge } from '../lib/language-filter';

/**
 * The language picker in the flow's header, on every screen but the camera,
 * shown when the workflow (or the app) sets `languageSelector`: a globe and
 * the current language's code ("EN"), opening a searchable list of every
 * language, as a bottom sheet on a phone-width screen and a menu otherwise. A pick switches the whole flow, once its pack has loaded, so the
 * screen never flashes English in between.
 */
export function LanguageMenu() {
  const t = useText();
  const { code } = useFlowLanguage();
  const choice = useLanguageChoice();
  // A bottom sheet on a phone-width screen, as every picker in the SDK opens
  // there (PickerSurface); a menu under the button otherwise.
  const sheet = usePickerSheet();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);
  const current = SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0]!;
  const rows = useMemo(() => filterLanguages(SUPPORTED_LANGUAGES, query), [query]);
  if (!choice) return null;

  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const pick = (next: string) => {
    close();
    if (next === code) return;
    void loadLanguagePack(next).then(() => choice.choose(next));
  };

  const trigger = (
    <button
      type="button"
      onClick={sheet ? () => setOpen(true) : undefined}
      className="relative flex h-8 items-center gap-1.5 rounded-full px-2.5 text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none"
      aria-label={t('welcome.language.change', { language: current.native })}
    >
      <Globe className="h-4 w-4" />
      <span className="text-xs font-semibold tracking-wide">{languageBadge(current.code)}</span>
    </button>
  );

  const search = (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
      <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('welcome.language.search')}
        aria-label={t('welcome.language.search')}
        autoComplete="off"
        spellCheck={false}
        className="h-full flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
    </div>
  );

  const list = (
    <div
      role="radiogroup"
      aria-label={t('welcome.language.title')}
      className={cn('overflow-y-auto p-1.5', sheet ? 'min-h-0 flex-1 overscroll-contain pb-6' : 'max-h-80')}
    >
      {rows.length === 0 ? (
        <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t('welcome.language.noMatch')}</p>
      ) : (
        rows.map((language) => (
          <LanguageRow key={language.code} language={language} selected={language.code === current.code} onPick={pick} />
        ))
      )}
    </div>
  );

  if (sheet) {
    return (
      <>
        {trigger}
        <Drawer open={open} direction="bottom" shouldScaleBackground={false} onOpenChange={(next) => !next && close()}>
          <DrawerContent direction="bottom" className="max-h-[85%]">
            <SheetHeader title={t('welcome.language.title')} onClose={close} classic />
            <div className="flex min-h-0 flex-1 flex-col">
              {search}
              {list}
            </div>
          </DrawerContent>
        </Drawer>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0" aria-label={t('welcome.language.title')}>
        {/* The menu portals out of the flow's dialog, whose scroll lock let
            the list move only by its thumb on the hosted link (2026-12-08):
            DropdownSurface makes the dialog's guards stand down while open. */}
        <DropdownSurface menuRef={menuRef}>
          <div>
            {search}
            {list}
          </div>
        </DropdownSurface>
      </PopoverContent>
    </Popover>
  );
}

const LanguageRow = memo(function LanguageRow({
  language,
  selected,
  onPick,
}: {
  language: SupportedLanguage;
  selected: boolean;
  onPick: (code: string) => void;
}) {
  // The English name is a second line only where it says something new.
  const secondary = language.english !== language.native ? language.english : null;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={secondary ? `${language.native}, ${secondary}` : language.native}
      onClick={() => onPick(language.code)}
      className={cn(
        'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-start transition-colors hover:bg-muted',
        selected && 'bg-muted',
      )}
    >
      <span className="min-w-0 flex-1">
        {/* Each name reads in its own direction (bdi isolates it), while every
            row stays aligned to the list's start, Arabic included. */}
        <span className={cn('block truncate text-sm', selected && 'font-medium')}>
          <bdi>{language.native}</bdi>
        </span>
        {secondary ? <span className="block truncate text-xs text-muted-foreground">{secondary}</span> : null}
      </span>
      {selected ? <Check className="h-4 w-4 shrink-0 text-primary" /> : null}
    </button>
  );
});
