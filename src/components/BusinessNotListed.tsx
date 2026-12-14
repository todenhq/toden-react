'use client';

// The way to a company the search does not have, and the way back.
//
// Under the search, a card in the calm language the mobile SDKs' chip intro
// set: a soft grouped surface with no border, a round tinted tile, "Not in the
// registry?" and a softer "Enter the details yourself.", and a chevron. It used
// to be a faint text link people missed. It opens the full details form
// straight away; on that form a small link leads back to the search. Corners
// stop at the workflow's radius (rounded-xl). Mirrors the RN SDK's
// screens/BusinessNotListed.tsx and Flutter's business_not_listed.dart.
import { ChevronRight, PenLine, Search } from './icons';
import { useText } from '../i18n';

/** The "Not in the registry?" card under the search: one button. */
export function BusinessNotListedCard({ onClick }: { onClick: () => void }) {
  const t = useText();
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-xl bg-muted/50 p-4 text-start transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        aria-hidden
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"
      >
        <PenLine className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{t('business.search.notListedTitle')}</span>
        {/* A space between the two, so a screen reader reads them as two sentences. */}{' '}
        <span className="block text-sm text-muted-foreground">{t('business.search.notListedBody')}</span>
      </span>
      <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground rtl:-scale-x-100" />
    </button>
  );
}

/** On the typed-in form: back to the search, in the search box's own words. */
export function BusinessSearchInsteadLink({ onClick }: { onClick: () => void }) {
  const t = useText();
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-start gap-1.5 text-start text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      {/* The icon stays beside the first line when the label wraps. */}
      <Search className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      {t('business.search.placeholder')}
    </button>
  );
}
