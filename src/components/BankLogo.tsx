import { useState, type ReactNode } from 'react';

import { Landmark } from './icons';
import { cn } from '../lib/utils';

// A bank's logo beside its name in the bank account step.
//
// A logo fills a white circle (a square logo becomes a round badge, a wordmark
// sits across it), white in both themes because logos are drawn for white.
// Around it, touching it, runs a thick ring in the logo's own colour (served
// with the bank list as `logoColor`), strong enough to read as the bank's own
// colour and a little transparent so it frames the logo rather than
// competing. While a logo loads the circle is a quiet placeholder and the logo
// fades in once it arrives, so a long list never pops. A bank with no logo, or one that fails to load, shows a bank building
// in the organisation's colour, ringed the same way: every row still has a
// mark, and none of them pretends to be a brand. Keyed by bank where it is
// used, so a failure for one bank never hides the next one's logo.

const SIZES = {
  md: { ring: 'h-11 w-11 border-4', icon: 18 },
  sm: { ring: 'h-8 w-8 border-[3px]', icon: 14 },
} as const;

/** `#rrggbb` at 55%, or null for anything else, which falls back to the organisation's colour. */
function ringColor(color: string | null | undefined): string | null {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? `${color}8c` : null;
}

function Ring({ size, color, children }: { size: keyof typeof SIZES; color: string | null; children: ReactNode }) {
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 overflow-hidden rounded-full', !color && 'border-primary/55', SIZES[size].ring)}
      style={color ? { borderColor: color } : undefined}
    >
      {children}
    </span>
  );
}

export function BankLogo({ logo, color, size = 'md' }: { logo?: string | null; color?: string | null; size?: keyof typeof SIZES }) {
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>(logo ? 'loading' : 'failed');

  if (!logo || state === 'failed') {
    return (
      <Ring size={size} color={null}>
        <span className="flex h-full w-full items-center justify-center bg-primary/10 text-primary">
          <Landmark size={SIZES[size].icon} strokeWidth={1.8} />
        </span>
      </Ring>
    );
  }

  return (
    <Ring size={size} color={ringColor(color)}>
      <span className={cn('flex h-full w-full transition-colors duration-200', state === 'loaded' ? 'bg-white' : 'bg-muted')}>
        <img
          src={logo}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => setState('loaded')}
          onError={() => setState('failed')}
          className={cn(
            'h-full w-full object-contain transition-opacity duration-200 ease-out motion-reduce:transition-none',
            state === 'loaded' ? 'opacity-100' : 'opacity-0',
          )}
        />
      </span>
    </Ring>
  );
}
