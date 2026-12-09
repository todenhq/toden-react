import { useEffect, useRef, type CSSProperties } from 'react';
import { useText } from '../i18n';
import { VerificationError } from '../types/verification';
import { Button } from './ui/button';
import { BellRing, Check, IdCard, Search } from './icons';
import { cn } from '../lib/utils';
import { ALREADY_VERIFIED_CODE, PENDING_TRACK, repeatRefusalKeys, type RepeatRefusal } from '../lib/repeat-refusal';

// ─── The refused-repeat screen ──────────────────────────────────────────────
//
// The workflow refuses a repeat and this person is already verified, or still
// being checked, on it (lib/repeat-refusal.ts). Drawn as one of the flow's
// finished screens, not an error: an 88px badge, the heading, a staggered
// entrance (0 / 200 / 320 / 440 / 600 ms) and Close at the bottom. Still being
// checked shows the ID card with a turning arc and where the earlier
// verification is (received, being checked now, then the result). The screen
// keeps the SDK's own description: the server's sentence for an approval
// repeats the title, so it goes to the app through onError. Mirrors the RN
// SDK's components/flow/SessionRepeatRefused.tsx and Flutter's
// widgets/repeat_refusal_screen.dart; keep the three in lockstep.

/**
 * Fire `onError` ONCE with `already_verified` or `verification_pending`, the
 * first time the run is refused, whichever call learned it (the session start
 * or the submission). `details.verificationId` names the verification that
 * already exists, so the app can show its own state.
 */
export function useReportRepeat(
  repeat: RepeatRefusal | null,
  onError: ((error: VerificationError) => void) | undefined,
  describe: (repeat: RepeatRefusal) => string,
): void {
  const reported = useRef(false);
  useEffect(() => {
    if (!repeat || reported.current) return;
    reported.current = true;
    try {
      onError?.(new VerificationError(
        repeat.code,
        describe(repeat),
        repeat.verificationId ? { verificationId: repeat.verificationId } : undefined,
      ));
    } catch {
      /* a consumer's handler must never break the flow */
    }
  }, [repeat, onError, describe]);
}

/** Fades a block in after `ms`, keeping its place while it waits. */
const enter = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms`, animationFillMode: 'both' });

const TRACK_ICONS = [Check, Search, BellRing] as const;

/** `onClose` absent: nothing to close to, so no button. */
export function SessionRepeatScreen({ repeat, onClose }: { repeat: RepeatRefusal; onClose?: () => void }) {
  const t = useText();
  const keys = repeatRefusalKeys(repeat.code);
  const verified = repeat.code === ALREADY_VERIFIED_CODE;
  return (
    <div className='flex min-h-full flex-col justify-between gap-6 py-6' role={verified ? 'status' : 'alert'}>
      <div className='flex flex-col items-center'>
        <div className='animate-fade-in' style={enter(0)} aria-hidden>
          {verified ? (
            <div className='flex h-[88px] w-[88px] items-center justify-center rounded-full border-2 border-[var(--verification-success)]/30 bg-[var(--verification-success)]/10'>
              <Check className='h-11 w-11 text-[var(--verification-success)]' />
            </div>
          ) : (
            <div className='relative h-[88px] w-[88px]'>
              <div className='flex h-full w-full items-center justify-center rounded-full border-2 border-primary/15 bg-primary/[0.08]'>
                <IdCard className='h-10 w-10 text-primary' />
              </div>
              {/* The arc turns once every 1.6 s; with reduced motion it stays still. */}
              <span
                className='absolute inset-0 rounded-full border-2 border-transparent border-r-primary border-t-primary animate-spin motion-reduce:animate-none'
                style={{ animationDuration: '1.6s', animationTimingFunction: 'linear' }}
              />
            </div>
          )}
        </div>

        <h2 className='mt-6 text-center text-2xl font-semibold leading-tight font-heading animate-fade-in' style={enter(200)}>
          {t(keys.title)}
        </h2>
        <p className='mt-2 max-w-[340px] text-center text-sm leading-relaxed text-muted-foreground animate-fade-in' style={enter(320)}>
          {t(keys.description)}
        </p>

        {verified ? null : (
          <div
            className='mt-6 w-full overflow-hidden rounded-2xl border border-primary/15 bg-primary/[0.04] px-4 py-4 text-start animate-fade-in'
            style={enter(440)}
          >
            {PENDING_TRACK.map(({ stage, title, caption }, i) => {
              const Icon = TRACK_ICONS[i]!;
              const active = i === 1;
              return (
                <div key={title} className='relative flex gap-3 pb-4 last:pb-0'>
                  {i < PENDING_TRACK.length - 1 && (
                    <span className='absolute bottom-0 start-[15px] top-9 w-px bg-primary/20' aria-hidden />
                  )}
                  <span
                    className={cn(
                      'relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                      active
                        ? 'bg-primary text-primary-foreground shadow-[0_0_0_4px] shadow-primary/15'
                        : 'bg-primary/10 text-primary',
                    )}
                  >
                    <Icon className='h-4 w-4' />
                  </span>
                  <span className='min-w-0 pt-0.5'>
                    <span className={cn('block text-[10px] font-semibold uppercase tracking-wider', active ? 'text-primary' : 'text-muted-foreground')}>
                      {t(stage)}
                    </span>
                    <span className='block text-sm font-medium leading-tight'>{t(title)}</span>
                    <span className='mt-0.5 block text-xs leading-snug text-muted-foreground'>{t(caption)}</span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {onClose ? (
        <Button className='w-full animate-fade-in' style={enter(600)} onClick={onClose}>
          {t('common.close')}
        </Button>
      ) : null}
    </div>
  );
}
