'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { Drawer as DrawerPrimitive } from 'vaul';
import { cn } from '../../lib/utils';
import { X } from '../icons';
import { useThemeVars } from '../../lib/theme-context';
import { usePortalHost } from '../../lib/sdk-frame-context';
import { useModalSurface } from '../../lib/modal-surface';
import { useDesktopPointer } from '../../lib/use-desktop-pointer';
import { useText } from '../../i18n';

function Drawer({ shouldScaleBackground = true, ...props }: React.ComponentProps<typeof DrawerPrimitive.Root>) {
  return <DrawerPrimitive.Root shouldScaleBackground={shouldScaleBackground} {...props} />;
}

const DrawerTrigger = DrawerPrimitive.Trigger;
const DrawerPortal = DrawerPrimitive.Portal;
const DrawerClose = DrawerPrimitive.Close;

function DrawerOverlay({ className, ...props }: React.ComponentProps<typeof DrawerPrimitive.Overlay>) {
  return (
    <DrawerPrimitive.Overlay
      className={cn('fixed inset-0 z-50 bg-black/50', className)}
      {...props}
    />
  );
}

function DrawerContent({
  className,
  children,
  style,
  direction = 'bottom',
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Content> & {
  /**
   * Must match the `direction` on the Drawer root. `bottom` (default) is the
   * mobile sheet, floating as the React Native and Flutter sheets do: 8px off
   * the screen's sides and bottom, all four corners round, a faint
   * brand-tinted edge and a slim grab handle at the lip. Its corner radius is
   * `--sdk-sheet-radius` (28px when unset): where the sheet meets a screen's
   * own corners, as in the builder's phone preview, the host sets it to that
   * screen's radius less the 8px gap so the two curves run together. `right` is the
   * desktop side sheet — full-height panel sliding in from the right, no
   * handle.
   *
   * On a computer, inside the verification window, a bottom sheet is the
   * window's own (user, 2026-12-11): it rises from the window's bottom, as wide
   * as the window and at most 85% of its height, its top corners rounded and
   * its bottom ones the window's, the scrim over the window only. It drags
   * down to close as on a phone. Every question that was a dialog on a
   * computer opens this way (WindowDialog).
   */
  direction?: 'bottom' | 'right';
}) {
  // verification-root only restores the DEFAULT tokens inside the portal; the brand
  // overrides are inline vars on the modal root, so re-apply them here.
  const themeVars = useThemeVars();
  // SdkFrame mounts portal into the SDK's shadow frame; null = document.body.
  const portalHost = usePortalHost();
  const surface = useModalSurface();
  const desktop = useDesktopPointer();
  const inWindow = direction === 'bottom' && desktop && surface !== null;
  return (
    <DrawerPortal container={(inWindow ? surface : portalHost) ?? undefined}>
      <DrawerOverlay className={inWindow ? 'absolute rounded-[inherit]' : undefined} />
      <DrawerPrimitive.Content
        className={cn(
          // `text-foreground` is load-bearing: in a shadow-isolated mount the
          // host reset (`all: initial`) severs inherited page colour, so a
          // surface that only sets its background renders BLACK text — on a
          // dark theme, black on near-black. Same pattern as DialogContent.
          'verification-root fixed z-50 flex flex-col bg-background text-foreground',
          inWindow
            ? // The window's own sheet: placed in the window (absolute), full width.
              'absolute inset-x-0 bottom-0 max-h-[85%] overflow-hidden rounded-b-[inherit] rounded-t-[var(--verification-radius-window,1.5rem)] border-t border-border'
            : direction === 'right'
            ? // A plain full-height panel — no rounded corners, no border;
              // the overlay alone separates it from the page. Wide enough
              // that the phone handoff's QR code and text have room (user
              // decision 2026-12-11); a narrow window gets the full width.
              'inset-y-0 right-0 h-full w-full max-w-xl'
            : // Clipped by its corners: a scrolling body runs to the lip and
              // slides under the curve, as the system sheet does.
              'inset-x-2 bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] mt-24 h-auto overflow-hidden rounded-[var(--sdk-sheet-radius,28px)] border border-primary/20',
          className,
          // Width and height rules a caller set for a sheet at the foot of the
          // whole screen do not apply inside the window.
          inWindow && 'mx-0 mt-0 max-h-[85%] max-w-none sm:mx-0 sm:max-w-none',
        )}
        style={{ ...themeVars, ...style }}
        {...props}
      >
        <PinnedSheetBar direction={direction}>{children}</PinnedSheetBar>
      </DrawerPrimitive.Content>
    </DrawerPortal>
  );
}

// ---------------------------------------------------------------------------
// The pinned bar (all SDKs, user 2026-12-12): the iOS large-title sheet. The
// handle and the close button sit in a slim bar that never scrolls; the hero,
// the large title and its line scroll with the body under it. Once the large
// title has gone under the bar, a compact copy of it fades and slides into the
// bar and a hairline shows under the bar; scrolling back up reverses it.
// ---------------------------------------------------------------------------

/** Where a sheet's close button and classic title are drawn: inside the pinned bar. */
interface SheetBarSlots {
  close: HTMLElement;
  title: HTMLElement;
}

const SheetBarContext = React.createContext<SheetBarSlots | null>(null);

/** The pinned bar's slots, or null outside a sheet (a body rendered on its own). */
export function useSheetBar(): SheetBarSlots | null {
  return React.useContext(SheetBarContext);
}

/** The bar's height: 12 above the 32px close, 8 under it. */
export const SHEET_BAR_HEIGHT = 52;
/** The compact title's fade and slide. */
export const SHEET_BAR_FADE_MS = 180;

/**
 * The bar's geometry as inline styles, logical sides for right-to-left: it
 * must not depend on utilities the compiled stylesheet may not carry yet (a
 * missing `start-5` left the classic title flush with the sheet's edge). The
 * close sits 12 from the top and the end; the classic title starts 20 in, as
 * the classic header did; the compact title is centred between 56 each side.
 */
const BAR = {
  handle: { insetInline: 0, top: 8, marginInline: 'auto', width: 36, height: 5 },
  classicTitle: { insetInlineStart: 20, insetInlineEnd: 56, top: 12, height: 32 },
  compactTitle: { insetInline: 56, top: 12, height: 32 },
  close: { insetInlineEnd: 12, top: 12 },
  hairline: { insetInline: 0, bottom: 0, height: 1 },
} satisfies Record<string, React.CSSProperties>;

/** Collapsed once the large title's foot has gone under the bar's foot. */
export function sheetTitleCollapsed(titleBottom: number, barBottom: number): boolean {
  return titleBottom <= barBottom + 0.5;
}

/** The compact title's and the hairline's look for a state: opacity and a short slide. */
export function sheetBarMotion(collapsed: boolean, reducedMotion: boolean): {
  title: React.CSSProperties;
  hairline: React.CSSProperties;
} {
  const transition = reducedMotion
    ? 'none'
    : `opacity ${SHEET_BAR_FADE_MS}ms ease-out, transform ${SHEET_BAR_FADE_MS}ms ease-out`;
  return {
    title: { opacity: collapsed ? 1 : 0, transform: collapsed ? 'translateY(0)' : 'translateY(6px)', transition },
    hairline: { opacity: collapsed ? 1 : 0, transition: reducedMotion ? 'none' : `opacity ${SHEET_BAR_FADE_MS}ms ease-out` },
  };
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!query) return;
    setReduced(query.matches);
    const onChange = () => setReduced(query.matches);
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

/**
 * The large title a sheet scrolls: one marked `data-sheet-title` (SheetIntro),
 * else the dialog's own title (the element its `aria-labelledby` names). A
 * title drawn in the bar itself (a classic header) never collapses.
 */
function findLargeTitle(content: HTMLElement, bar: HTMLElement): HTMLElement | null {
  const marked = content.querySelector<HTMLElement>('[data-sheet-title]');
  const labelledBy = content.getAttribute('aria-labelledby');
  const named = labelledBy ? content.querySelector<HTMLElement>(`[id="${labelledBy.replace(/"/g, '\\"')}"]`) : null;
  const title = marked ?? named;
  return title && !bar.contains(title) ? title : null;
}

/**
 * The bar as drawn: the handle (a bottom sheet), the classic title's slot,
 * the compact title (hidden from screen readers: the dialog keeps its real
 * title as its name), the close button's slot and the hairline.
 */
export function SheetBar({
  direction,
  collapsed,
  compactTitle,
  reducedMotion,
  barRef,
  titleHostRef,
  closeHostRef,
}: {
  direction: 'bottom' | 'right';
  collapsed: boolean;
  compactTitle: string;
  reducedMotion: boolean;
  barRef?: React.Ref<HTMLDivElement>;
  titleHostRef?: React.Ref<HTMLDivElement>;
  closeHostRef?: React.Ref<HTMLDivElement>;
}) {
  const motion = sheetBarMotion(collapsed, reducedMotion);
  return (
    <div
      ref={barRef}
      data-sheet-bar=""
      data-collapsed={collapsed ? '' : undefined}
      className="relative shrink-0"
      style={{ height: SHEET_BAR_HEIGHT }}
    >
      {direction === 'bottom' && (
        <div aria-hidden className="absolute rounded-full bg-border" style={BAR.handle} />
      )}
      <div ref={titleHostRef} data-sheet-bar-title="" className="absolute flex min-w-0 items-center" style={BAR.classicTitle} />
      <div
        aria-hidden
        data-sheet-compact-title=""
        className="pointer-events-none absolute flex items-center justify-center"
        style={{ ...BAR.compactTitle, ...motion.title }}
      >
        <span className="truncate font-heading text-base font-semibold text-foreground">{compactTitle}</span>
      </div>
      <div ref={closeHostRef} data-sheet-bar-close="" className="absolute" style={BAR.close} />
      <div aria-hidden data-sheet-hairline="" className="absolute bg-border" style={{ ...BAR.hairline, ...motion.hairline }} />
    </div>
  );
}

/** A slot element portals render into before the bar is in the page. */
function slotElement(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const el = document.createElement('div');
  el.style.display = 'contents';
  return el;
}

/**
 * The bar above a sheet's content, and the watch on its scrolling. The slots
 * are made before the first paint and moved into the bar in a layout effect,
 * so a close button portalled into them is in place before the dialog moves
 * focus (focus order is the one it was: the close first).
 */
function PinnedSheetBar({ direction, children }: { direction: 'bottom' | 'right'; children: React.ReactNode }) {
  const [slots] = React.useState<SheetBarSlots | null>(() => {
    const close = slotElement();
    const title = slotElement();
    return close && title ? { close, title } : null;
  });
  const barRef = React.useRef<HTMLDivElement>(null);
  const titleHostRef = React.useRef<HTMLDivElement>(null);
  const closeHostRef = React.useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = React.useState(false);
  const [compactTitle, setCompactTitle] = React.useState('');
  const reducedMotion = usePrefersReducedMotion();

  React.useLayoutEffect(() => {
    if (!slots) return;
    titleHostRef.current?.appendChild(slots.title);
    closeHostRef.current?.appendChild(slots.close);
  }, [slots]);

  React.useEffect(() => {
    const bar = barRef.current;
    const content = bar?.parentElement;
    if (!bar || !content) return;
    let frame = 0;
    const measure = () => {
      const title = findLargeTitle(content, bar);
      if (!title) {
        setCollapsed(false);
        return;
      }
      setCompactTitle(title.textContent?.trim() ?? '');
      setCollapsed(sheetTitleCollapsed(title.getBoundingClientRect().bottom, bar.getBoundingClientRect().bottom));
    };
    // Scroll does not bubble: listen in the capture phase, for whichever body scrolls.
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    content.addEventListener('scroll', onScroll, true);
    return () => {
      cancelAnimationFrame(frame);
      content.removeEventListener('scroll', onScroll, true);
    };
  }, []);

  return (
    <SheetBarContext.Provider value={slots}>
      <SheetBar
        direction={direction}
        collapsed={collapsed}
        compactTitle={compactTitle}
        reducedMotion={reducedMotion}
        barRef={barRef}
        titleHostRef={titleHostRef}
        closeHostRef={closeHostRef}
      />
      {children}
    </SheetBarContext.Provider>
  );
}

/**
 * The round close (user, 2026-12-12): a 32px muted circle with the X inside a
 * 44px touch target. In a sheet it is drawn in the pinned bar, 12px from the
 * top and the end edge, and stays there while the body scrolls. Rendered on its
 * own (a body in a test) it sits where it is written, pulled into the corner as
 * before.
 */
export function SheetCloseButton({ onClick, label }: { onClick: () => void; label?: string }) {
  const t = useText();
  const bar = useSheetBar();
  const button = (
    <button
      type="button"
      onClick={onClick}
      aria-label={label ?? t('common.close')}
      data-sheet-close=""
      className={cn(
        'relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors',
        'hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        // The 44px touch target around the 32px circle.
        'after:absolute after:-inset-1.5',
        !bar && '-me-3 -mt-[13px]',
      )}
    >
      <X className="h-4 w-4" aria-hidden />
    </button>
  );
  return bar ? createPortal(button, bar.close) : button;
}

/** Longest the close slide takes; the sheet goes even if no end event comes. */
const CLOSE_FALLBACK_MS = 600;

/**
 * Closing a sheet that its parent mounts while it is open. Removing it at once
 * skips the slide down, so `close` (and a drag or an outside tap) first turns
 * the drawer closed, and `onClosed` (the parent unmounting it) runs when the
 * slide has finished. Spread `rootProps` on the Drawer root.
 */
export function useSheetClose(onClosed: () => void) {
  const [open, setOpen] = React.useState(true);
  const done = React.useRef(false);
  const timer = React.useRef<number | undefined>(undefined);
  const finish = React.useCallback(() => {
    window.clearTimeout(timer.current);
    if (done.current) return;
    done.current = true;
    onClosed();
  }, [onClosed]);
  const close = React.useCallback(() => {
    setOpen(false);
    timer.current = window.setTimeout(finish, CLOSE_FALLBACK_MS);
  }, [finish]);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);
  return {
    close,
    rootProps: {
      open,
      onOpenChange: (next: boolean) => {
        if (!next) close();
      },
      onAnimationEnd: (isOpen: boolean) => {
        if (!isOpen) finish();
      },
    },
  };
}

/**
 * The house sheet header: the title, an optional line under it, and the round
 * close button. One header for every sheet, so the close button looks and sits
 * the same wherever a sheet opens, as on the mobile SDKs.
 *
 * The close is drawn in the pinned bar (SheetCloseButton). The titled header
 * (2026-12-02, as the mobile SDKs' FloatingSheet) is the large title: the
 * larger heading and its line in the softer text at body size, placed at the
 * top of the sheet's scrolling body so it scrolls under the bar and collapses
 * into it. `classic` keeps the selects' and the country picker's small title,
 * drawn in the bar itself beside the close, so it never scrolls.
 */
function SheetHeader({
  title,
  description,
  onClose,
  closeLabel,
  classic = false,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  onClose: () => void;
  closeLabel?: string;
  /** Kept for callers; the bar is the same either way. */
  direction?: 'bottom' | 'right';
  classic?: boolean;
}) {
  const bar = useSheetBar();
  const close = <SheetCloseButton onClick={onClose} label={closeLabel} />;
  if (classic) {
    const heading = (
      <div className="min-w-0 flex-1">
        <DrawerTitle className="truncate font-heading text-base font-semibold leading-6">{title}</DrawerTitle>
        {description && <DrawerDescription className="truncate text-xs">{description}</DrawerDescription>}
      </div>
    );
    if (bar) {
      return (
        <>
          {createPortal(heading, bar.title)}
          {close}
        </>
      );
    }
    return (
      <div className="flex shrink-0 items-start gap-3 pb-2 pe-3 ps-5 pt-1">
        {heading}
        {close}
      </div>
    );
  }
  return (
    <div className="flex shrink-0 items-start gap-3 pb-4 pt-1">
      <div className="min-w-0 flex-1">
        <DrawerTitle data-sheet-title="" className="font-heading text-2xl font-semibold leading-tight text-foreground">
          {title}
        </DrawerTitle>
        {description && <DrawerDescription className="mt-1 text-base">{description}</DrawerDescription>}
      </div>
      {close}
    </div>
  );
}

function DrawerHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('grid gap-1.5 p-4 text-center sm:text-start', className)} {...props} />;
}

function DrawerFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mt-auto flex flex-col gap-2 p-4', className)} {...props} />;
}

function DrawerTitle({ className, ...props }: React.ComponentProps<typeof DrawerPrimitive.Title>) {
  return (
    <DrawerPrimitive.Title
      className={cn('text-lg font-semibold leading-none tracking-tight', className)}
      {...props}
    />
  );
}

function DrawerDescription({ className, ...props }: React.ComponentProps<typeof DrawerPrimitive.Description>) {
  return (
    <DrawerPrimitive.Description
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  );
}

export {
  Drawer,
  DrawerPortal,
  DrawerOverlay,
  DrawerTrigger,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerFooter,
  DrawerTitle,
  DrawerDescription,
  SheetHeader,
};
