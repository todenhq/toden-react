'use client';

import { memo, useMemo, useState } from 'react';
import { Drawer, DrawerContent, DrawerTitle, SheetCloseButton } from './ui/drawer';
import { SheetHero } from './SheetParts';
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
 * language, always in a bottom sheet: inside the flow's window on a computer
 * (DrawerContent), from the screen's foot on a phone. A pick switches the
 * whole flow, once its pack has loaded, so the screen never flashes English
 * in between.
 */
export function LanguageMenu() {
  const t = useText();
  const { code } = useFlowLanguage();
  const choice = useLanguageChoice();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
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
      onClick={() => setOpen(true)}
      className="relative flex h-8 items-center gap-1.5 rounded-full px-2.5 text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none"
      aria-label={t('welcome.language.change', { language: current.native })}
    >
      <Globe className="h-4 w-4" />
      <span className="text-xs font-semibold tracking-wide">{languageBadge(current.code)}</span>
    </button>
  );

  const search = (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-6">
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
      className="p-1.5 pb-6"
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

  return (
    <>
      {trigger}
      <Drawer open={open} direction="bottom" shouldScaleBackground={false} onOpenChange={(next) => !next && close()}>
        <DrawerContent direction="bottom" className="max-h-[85%] sm:mx-auto sm:max-w-md">
          {/* The house hero header (user, 2026-12-12), as the Test IDs and
              camera sheets: the close in the pinned bar, the globe in its
              rings and the large title scrolling away, then the search, which
              pins under the bar once it reaches the top so it is always in
              reach while the list scrolls. */}
          <SheetCloseButton onClick={close} label={t('welcome.language.close')} />
          <div data-sheet-body="" data-language-sheet="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="px-6 pb-4 pt-1">
              <SheetHero icon={Globe} />
              <DrawerTitle className="mt-4 font-heading text-2xl font-semibold text-foreground">
                {t('welcome.language.title')}
              </DrawerTitle>
            </div>
            <div data-language-search="" className="sticky z-10 bg-background" style={{ top: 0 }}>
              {search}
            </div>
            {list}
          </div>
        </DrawerContent>
      </Drawer>
    </>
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
