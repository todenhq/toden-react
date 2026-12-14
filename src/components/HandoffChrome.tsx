'use client';

import React, { useReducer, useState } from 'react';
import { Moon, Sun } from './icons';
import { BrandLogoChip } from './BrandLogoChip';
import { useBranding } from '../hooks/useBranding';
import { themeRootOrDocument, useThemeRoot } from '../lib/sdk-frame-context';
import { useText } from '../i18n';

// The top row of a phone handoff window: the organisation's logo and name on
// the left, the theme toggle beside the language and close controls on the
// right. Shared by the welcome gate (DeviceHandoffGate) and the capture step's
// "Use your phone instead" (PhoneCaptureSheet), so both windows read the same.

/** Light or dark, for the SDK's theme root (never the host page's <html> when isolated). */
export function HandoffThemeToggle() {
  const t = useText();
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  // The SDK's theme root: SdkFrame's shadow frame when isolated (so the
  // toggle never rewrites the host page's <html> class), else documentElement.
  const root = themeRootOrDocument(useThemeRoot());
  const dark = root?.classList.contains('dark') ?? false;
  const toggle = () => {
    if (!root) return;
    const next = !root.classList.contains('dark');
    root.classList.toggle('dark', next);
    try { localStorage.setItem('myaza-kyc-theme', next ? 'dark' : 'light'); } catch { /* ignore */ }
    rerender();
  };
  return (
    <button
      type="button"
      onClick={toggle}
      className="flex h-8 w-8 items-center justify-center relative rounded-full text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none"
      aria-label={t(dark ? 'general.header.lightMode' : 'general.header.darkMode')}
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

export function HandoffBrand() {
  const t = useText();
  const { logo, companyName } = useBranding();
  const [failed, setFailed] = useState(false);
  const showLogo = Boolean(logo) && !failed;
  return (
    <div className="flex min-w-0 items-center gap-2">
      {showLogo && (
        <BrandLogoChip
          src={logo!}
          alt={companyName ? t('general.header.logoNamed', { company: companyName }) : t('general.header.logo')}
          onError={() => setFailed(true)}
        />
      )}
      {showLogo && companyName && <span className="truncate text-sm font-semibold text-foreground">{companyName}</span>}
    </div>
  );
}
