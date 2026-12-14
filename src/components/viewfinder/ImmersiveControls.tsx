import { MoveLeft, X } from '../icons';
import { CountryFlag } from '../CountryFlag';
import { cn } from '../../lib/utils';
import { useText } from '../../i18n';
import { GLASS_CLASSES, IMMERSIVE_GLASS } from './immersive-glass';
import { CameraChooser, type CameraChoice } from './CameraChooser';
import { SIDE_MARGIN, TOP_BAR_GAP, TOP_BAR_HEIGHT, safeTop, topBarTop } from '../../lib/immersive-layout';

// ─── The full-screen camera's top bar ───────────────────────────────────────
//
// Back on the left and the document being captured in the middle, with its
// side in the same pill ("Passport", "Driver's licence · Front"; redesign
// 2026-12-02: the side had a badge of its own on the right). One row, one
// height, one glass, so the guide below has nothing sitting on its edge.
// Mirrors the React Native SDK's components/viewfinder/ImmersiveControls.tsx.

/** The round glass back control, 44 across. */
export function BackButton({
  onClick,
  className,
  style,
  size = TOP_BAR_HEIGHT,
  label,
}: {
  onClick: () => void;
  className?: string;
  style?: React.CSSProperties;
  /** The inline camera's top row height (inline-layout.ts); the top bar's otherwise. */
  size?: number;
  /** Its spoken name: the liveness camera, which shares this button since
   *  2026-12-02, keeps its own translated "Back". */
  label?: string;
}) {
  const t = useText();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label ?? t('general.goBack')}
      className={cn(
        'pointer-events-auto flex shrink-0 items-center justify-center rounded-full transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70',
        GLASS_CLASSES,
        className,
      )}
      style={{ width: size, height: size, ...style }}
    >
      <MoveLeft size={glyphSize(size, 20)} className="rtl:-scale-x-100" aria-hidden />
    </button>
  );
}

/** A glyph drawn at `base` on the 44 top bar, scaled to a smaller control. */
function glyphSize(size: number, base: number): number {
  return size === TOP_BAR_HEIGHT ? base : Math.round((size * base) / TOP_BAR_HEIGHT);
}

/**
 * The round glass close control: the flow's own close, drawn where the scan
 * draws its side badge. Photo mode only; the caller leaves it out when the
 * flow cannot be closed. Mirrors the React Native SDK's CloseButton.
 */
export function CloseButton({
  onClick,
  className,
  style,
  size = TOP_BAR_HEIGHT,
}: {
  onClick: () => void;
  className?: string;
  style?: React.CSSProperties;
  size?: number;
}) {
  const t = useText();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t('common.close')}
      className={cn(
        'pointer-events-auto flex shrink-0 items-center justify-center rounded-full transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70',
        GLASS_CLASSES,
        className,
      )}
      style={{ width: size, height: size, ...style }}
    >
      <X size={glyphSize(size, 20)} aria-hidden />
    </button>
  );
}

/**
 * Flag + document name, so the person can see WHICH document is expected. The
 * flag carries the country on its own: a name beside it is the same fact
 * twice, and it reads faster at a glance than text.
 */
export function DocumentPill({
  label,
  country,
  maxWidth,
  height = TOP_BAR_HEIGHT,
  fontSize,
  flagClassName = 'h-5 w-5',
  side,
}: {
  label: string;
  country?: string | null;
  maxWidth: string;
  /** The inline camera's sizes (inline-layout.ts); the top bar's otherwise. */
  height?: number;
  fontSize?: number;
  flagClassName?: string;
  /** The side being scanned, said in the same pill ("Passport · Front"). Left
   *  out for a one-sided document, which has no side to name. */
  side?: 'front' | 'back';
}) {
  const t = useText();
  const sideWord = side ? sentenceCase(t(side === 'back' ? 'uploadDocument.camera.sideBack' : 'uploadDocument.camera.sideFront')) : null;
  return (
    <div
      role="heading"
      aria-level={2}
      aria-label={
        sideWord
          ? t(side === 'back' ? 'uploadDocument.cameraBar.pillBack' : 'uploadDocument.cameraBar.pillFront', { document: label })
          : undefined
      }
      className={cn('flex min-w-0 items-center gap-2 rounded-full px-3.5', GLASS_CLASSES)}
      style={{ height, maxWidth }}
    >
      {country && (
<CountryFlag code={country} className={cn(flagClassName, 'shrink-0')} />
      )}
      <span
        className="min-w-0 truncate text-[15px] font-semibold leading-5"
        style={fontSize ? { fontSize } : undefined}
      >
        {label}
      </span>
      {sideWord && (
        <span
          aria-hidden="true"
          className="shrink-0 whitespace-nowrap text-[15px] font-medium leading-5"
          style={{ color: IMMERSIVE_GLASS.caption, ...(fontSize ? { fontSize } : null) }}
        >
          {`· ${sideWord}`}
        </span>
      )}
    </div>
  );
}

/** The side's word as a pill shows it: "Front", whatever case the text is in. */
function sentenceCase(word: string): string {
  return word ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

/**
 * Back and the document (with its side) on one row. The document pill is
 * centred on the screen and is the item that gives way on a narrow phone: it
 * may use the width left between the two 44 controls, and truncates its label
 * past that.
 *
 * With an `onClose` the right-hand item is the close button: photo mode (no
 * `side`), as in the React Native SDK, and the desktop scan, whose camera
 * chooser sits in the bottom row instead (ImmersiveOverlay `desktop`).
 */
export function TopBar({
  onBack,
  country,
  documentLabel,
  side,
  onClose = null,
  cameraChoice = null,
}: {
  onBack: (() => void) | null;
  country?: string | null;
  documentLabel: string;
  /** The side, named in the document pill. Left out in photo mode and for a one-sided document. */
  side?: 'front' | 'back';
  /** No longer drawn: the side badge's dot was its only use (2026-12-02). */
  primaryColor?: string;
  /** Photo mode and the desktop scan: close the whole flow. */
  onClose?: (() => void) | null;
  /** The cameras to choose between (CameraChooser), at the end of the bar.
   *  Not drawn beside the close control: photo mode has no room for it. */
  cameraChoice?: CameraChoice | null;
}) {
  // One pill says the document and its side, so both sides of the bar are one
  // 44 control wide.
  const sideWidth = TOP_BAR_HEIGHT;
  const pillMax = `max(${TOP_BAR_HEIGHT}px, calc(100% - ${2 * (SIDE_MARGIN + sideWidth + TOP_BAR_GAP)}px))`;

  return (
    <div
      className="pointer-events-none absolute inset-x-0 z-20"
      style={{ top: safeTop(topBarTop(0)), height: TOP_BAR_HEIGHT }}
    >
      {onBack && <BackButton onClick={onBack} className="absolute top-0" style={{ insetInlineStart: SIDE_MARGIN }} />}
      <div className="absolute inset-x-0 top-0 flex justify-center">
        <DocumentPill label={documentLabel} country={country} maxWidth={pillMax} side={side} />
      </div>
      {onClose ? (
        <CloseButton onClick={onClose} className="absolute top-0" style={{ insetInlineEnd: SIDE_MARGIN }} />
      ) : (
        <CameraChooser choice={cameraChoice} className="absolute top-0" style={{ insetInlineEnd: SIDE_MARGIN }} />
      )}
    </div>
  );
}
