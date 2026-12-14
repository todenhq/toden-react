'use client';

import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/min';
import { Check, ChevronsUpDown, Search } from './icons';
import { Input } from './ui/input';
import { CountryFlag, FlagMark } from './CountryFlag';
import { cn } from '../lib/utils';
import { formatNationalNumber } from '../lib/phone-format';
import { useDropdownAnchor } from '../lib/use-dropdown-anchor';
import { eventPathIncludes } from '../lib/event-path';
import { PickerSurface, pickerListProps, usePickerSheet } from './PickerSurface';
import { useText } from '../i18n';
import { useFlowLanguage } from '../i18n/useFlowLanguage';
import { regionCountryName } from '../lib/regions';
import { useFieldBox } from './ui/field';

// Phone input with a searchable dial-code country picker + as-you-type
// national formatting (libphonenumber-js). Emits the E.164 value and validity.
//
// The dropdown is portaled to the dialog root (`.verification-root`) — NOT to
// document.body, which is where a Radix popover would land: Radix Dialog sets
// `pointer-events: none` on the body while open, so a menu there cannot be
// scrolled or clicked. Staying inside the dialog keeps pointer events and the
// focus trap, while clearing the step body's `overflow-y-auto`, which was
// clipping the list at the footer. See lib/use-dropdown-anchor.

// Last resort only, when neither a supplied number nor any country signal
// (including the IP-derived one) says otherwise.
const FALLBACK_COUNTRY = 'NG' as CountryCode;

interface CountryOption {
  code: CountryCode;
  name: string;
  dialCode: string;
}

export interface PhoneNumberInputProps {
  /**
   * An existing E.164 number to show, e.g. one the business register returned.
   *
   * Read ONCE, to seed the control. It is not a controlled input: the field
   * formats as you type, so re-deriving the national part from a prop on every
   * keystroke would fight the caret. Later changes to the prop are ignored, and
   * a value arriving after mount is picked up because the seed is keyed on it.
   */
  value?: string;
  /** Seed the dial-code picker (ISO-2) when `value` carries no country. */
  defaultCountry?: string;
  /**
   * The visitor's IP country. Pinned to the top of the list and tagged, so a
   * guess we made on their behalf is visible AS a guess and one tap away rather
   * than buried at its alphabetical position among two hundred others.
   */
  geoCountry?: string | null;
  disabled?: boolean;
  /**
   * The dial-code countries on offer (ISO-2), the workflow's choice; absent or
   * empty offers every country. With one, its code is shown fixed, with no picker.
   */
  countries?: readonly string[];
  /** The number box's id, so a <label htmlFor> names it. */
  inputId?: string;
  /** The line under the field (its hint or error), by id. */
  describedBy?: string;
  invalid?: boolean;
  required?: boolean;
  /** Fires on every edit with the E.164 value ('' until parseable) + validity. */
  onChange: (value: { e164: string; isValid: boolean; country: string }) => void;
  /** The dial-code country (ISO-2), first as the field opens and then on every change. */
  onCountryChange?: (country: string) => void;
  /** Fills the field from outside (the tester's test numbers) and focuses it. */
  handleRef?: React.Ref<PhoneNumberInputHandle>;
}

/** What `handleRef` gives: a deliberate fill, unlike the one-way `value` seed. */
export interface PhoneNumberInputHandle {
  /**
   * Shows `e164` in the field, with the dial code of `country` when that
   * country shares the number's calling code (else the number's own), and
   * reports it through `onChange`.
   */
  fill: (e164: string, country?: string | null) => void;
  focus: () => void;
}

export function PhoneNumberInput({
  value,
  defaultCountry,
  geoCountry,
  disabled,
  countries,
  inputId,
  describedBy,
  invalid,
  required,
  onChange,
  onCountryChange,
  handleRef,
}: PhoneNumberInputProps) {
  const t = useText();
  const { code: language } = useFlowLanguage();
  const offered = countries?.length ? countries.map((c) => c.toUpperCase()).sort().join(',') : '';
  const options = useMemo<CountryOption[]>(() => {
    const only = offered ? new Set(offered.split(',')) : null;
    return getCountries()
      .filter((code) => !only || only.has(code))
      .map((code) => ({ code, name: regionCountryName(code, language), dialCode: `+${getCountryCallingCode(code)}` }))
      .sort((a, b) => a.name.localeCompare(b.name, language));
  }, [offered, language]);
  // One country on offer: nothing to choose, so its code is shown fixed.
  const fixed = options.length === 1;

  // A supplied number decides its OWN dial code - it is a fact, where the
  // country prop is a guess. Falls through to the guess when there is no number
  // or it cannot be parsed.
  const supplied = useMemo(() => (value ? parsePhoneNumberFromString(value) : null), [value]);
  const seed = (supplied?.country ?? defaultCountry?.toUpperCase() ?? FALLBACK_COUNTRY) as CountryCode;

  // A seed outside the countries on offer gives way to the first one offered.
  const onOffer = (code: CountryCode) => options.some((o) => o.code === code);
  const [country, setCountry] = useState<CountryCode>(
    onOffer(seed) ? seed : onOffer(FALLBACK_COUNTRY) ? FALLBACK_COUNTRY : (options[0]?.code ?? FALLBACK_COUNTRY),
  );
  // The list can arrive after the field (a workflow resolved late): keep the
  // chosen code inside it.
  const firstOffered = options[0]?.code;
  const outside = !options.some((o) => o.code === country);
  useEffect(() => {
    if (outside && firstOffered) setCountry(firstOffered);
  }, [outside, firstOffered]);
  const [national, setNational] = useState(() =>
    supplied ? formatNationalNumber(supplied.nationalNumber, seed) : '',
  );

  // A number that arrives AFTER mount - the register's, prefilled a moment
  // later - has to reach the field, or we hold a value the applicant can
  // neither see nor correct and submit it as their answer.
  const seeded = useRef(value ?? '');
  useEffect(() => {
    if (!value || value === seeded.current) return;
    seeded.current = value;
    const parsed = parsePhoneNumberFromString(value);
    if (!parsed) return;
    const next = (parsed.country ?? country) as CountryCode;
    setCountry(next);
    setNational(formatNationalNumber(parsed.nationalNumber, next));
  }, [value, country]);
  // The dial-code country, for the tester's test numbers (asked for per country).
  const countryChanged = useRef(onCountryChange);
  countryChanged.current = onCountryChange;
  useEffect(() => {
    countryChanged.current?.(country);
  }, [country]);
  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(
    handleRef,
    () => ({
      fill: (e164, wanted) => {
        const parsed = parsePhoneNumberFromString(e164);
        if (!parsed) return;
        const asked = wanted?.toUpperCase() as CountryCode | undefined;
        const sharesCode = !!asked && getCountries().includes(asked) && getCountryCallingCode(asked) === parsed.countryCallingCode;
        const next = (sharesCode && onOffer(asked) ? asked : parsed.country ?? country) as CountryCode;
        const formatted = formatNationalNumber(parsed.nationalNumber, next);
        // The seed effect must not redo this fill when the parent passes the number back.
        seeded.current = parsed.number;
        setCountry(next);
        setNational(formatted);
        emit(next, formatted);
      },
      focus: () => inputRef.current?.focus({ preventScroll: true }),
    }),
  );
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  // Inside a field's box the dial codes span the box, not just the code button.
  const box = useFieldBox();
  const anchor = useDropdownAnchor(open, box ?? triggerRef, box ? { width: 'trigger', menuRef } : { menuRef });
  // A bottom sheet on a phone, as the mobile SDKs open it; a menu otherwise.
  const sheet = usePickerSheet();

  const selected = options.find((o) => o.code === country);

  const emit = (nextCountry: CountryCode, nextNational: string) => {
    const parsed = parsePhoneNumberFromString(nextNational, nextCountry);
    onChange({ e164: parsed?.number ?? '', isValid: parsed?.isValid() ?? false, country: nextCountry });
  };

  const handleNationalChange = (raw: string) => {
    const formatted = formatNationalNumber(raw, country);
    setNational(formatted);
    emit(country, formatted);
  };

  const pick = (code: CountryCode) => {
    setCountry(code);
    setOpen(false);
    setQuery('');
    emit(code, national); // re-parse the same digits under the new dial code
  };

  // Close on outside click / Escape; focus the search when opened. Neither in
  // the sheet: it takes its own outside taps and drags, and focusing would
  // raise the keyboard over the list before anyone asked to type.
  useEffect(() => {
    if (!open) return;
    if (!sheet) searchRef.current?.focus();
    const onPointerDown = (e: PointerEvent) => {
      // composedPath, not e.target: the SDK renders in a shadow frame and a
      // document listener sees retargeted events (see lib/event-path.ts). The
      // menu is portaled out of rootRef, so it has to be tested separately —
      // otherwise picking a country counts as clicking outside.
      if (eventPathIncludes(e, rootRef.current, menuRef.current)) return;
      setOpen(false);
      setQuery('');
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); setQuery(''); }
    };
    if (!sheet) document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, sheet]);

  const filtered = query.trim()
    ? options.filter((o) => {
        const q = query.trim().toLowerCase();
        return o.name.toLowerCase().includes(q) || o.dialCode.includes(q) || o.code.toLowerCase() === q;
      })
    : options;

  // Where they appear to be, lifted out of the alphabet. It stays subject to the
  // search, so typing still narrows to what was asked for rather than keeping a
  // row that does not match.
  const geo = geoCountry?.toUpperCase();
  const pinned = geo ? filtered.find((o) => o.code === geo) ?? null : null;
  const rest = pinned ? filtered.filter((o) => o.code !== pinned.code) : filtered;

  return (
    <div ref={rootRef} className="relative flex items-stretch gap-2">
      {fixed ? (
        <span
          aria-label={`${selected?.name ?? country} ${selected?.dialCode ?? ''}`}
          data-dial-code
          className="verification-field flex h-12 shrink-0 items-center gap-1.5 rounded-xl border border-input bg-muted/40 px-3 text-sm font-medium"
        >
          <CountryFlag code={country} className="h-5 w-5" title={selected?.name} />
          <span className="tabular-nums">{selected?.dialCode}</span>
        </span>
      ) : (
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-label={t('general.phone.countryCode')}
        disabled={disabled}
        data-dial-code
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'verification-field flex h-12 shrink-0 items-center gap-1.5 rounded-xl border border-input bg-background px-3 text-sm font-medium',
          'transition-colors hover:bg-accent/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50',
        )}
      >
        <CountryFlag code={country} className="h-5 w-5" title={selected?.name} />
        <span className="tabular-nums">{selected?.dialCode}</span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" aria-hidden />
      </button>
      )}

      <Input
        ref={inputRef}
        id={inputId}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        aria-required={required || undefined}
        placeholder={t('contact.phone.placeholder')}
        value={national}
        onChange={(e) => handleNationalChange(e.target.value)}
        disabled={disabled}
      />

      <PickerSurface
        sheet={sheet}
        open={open}
        onClose={() => {
          setOpen(false);
          setQuery('');
        }}
        title={t('contact.phone.codeTitle')}
        menuRef={menuRef}
        anchor={anchor}
      >
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('contact.phone.search')}
              aria-label={t('general.country.search')}
              className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div {...pickerListProps(sheet, anchor.maxHeight, 'p-1.5')}>
            {filtered.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-muted-foreground">{t('contact.phone.noMatches')}</p>
            ) : (
              <>
                {pinned && (
                  <>
                    <CountryRow
                      option={pinned}
                      selected={pinned.code === country}
                      badge={t('contact.phone.yourLocation')}
                      onPick={pick}
                    />
                    {rest.length > 0 && <div className="my-1.5 border-t border-border/70" />}
                  </>
                )}
                {rest.map((o) => (
                  <CountryRow
                    key={o.code}
                    option={o}
                    selected={o.code === country}
                    onPick={pick}
                  />
                ))}
              </>
            )}
          </div>
      </PickerSurface>
    </div>
  );
}

/**
 * One country in the dial-code list.
 *
 * Extracted so the pinned row and the alphabetical ones cannot drift apart -
 * they are the same control in two positions, and the pinned one only differs
 * by carrying a tag.
 */
function CountryRow({
  option,
  selected,
  badge,
  onPick,
}: {
  option: CountryOption;
  selected: boolean;
  badge?: string;
  onPick: (code: CountryCode) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onPick(option.code)}
      className={cn(
        'flex min-h-14 w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-start text-sm transition-colors',
        'hover:bg-accent focus-visible:bg-accent focus-visible:outline-none',
        selected && 'bg-primary/5 font-medium',
      )}
    >
      <FlagMark code={option.code} title={option.name} />
      <span className="flex-1 truncate">{option.name}</span>
      {badge && (
        <span className="shrink-0 rounded-full border border-primary/30 bg-primary/10 px-1.5 text-[10px] font-medium leading-4 text-primary">
          {badge}
        </span>
      )}
      <span className="tabular-nums text-muted-foreground">{option.dialCode}</span>
      {selected && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden />}
    </button>
  );
}
