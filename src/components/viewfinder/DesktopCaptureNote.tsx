import { CircleAlert, SwitchCamera } from '../icons';
import { cn } from '../../lib/utils';
import { useText } from '../../i18n';
import { GLASS_CLASSES, IMMERSIVE_GLASS, WARNING_COLOUR } from './immersive-glass';
import {
  DESKTOP_NOTE_LINE_HEIGHT,
  DESKTOP_NOTE_PADDING_V,
} from '../../lib/immersive-layout';

// ─── The desktop camera's note above the bottom row ─────────────────────────
//
// One thing at a time, on the camera's glass, in the slot ImmersiveOverlay
// keeps for it (lib/immersive-layout.ts DESKTOP_NOTE_HEIGHT), so the guide
// never moves when it changes:
//
//   a feed with no colour and another camera   "Switch camera", one press
//   a room that is too bright                  the warning, in amber
//   otherwise                                  how the photo is taken
//
// What sat under the inline desktop camera before it filled the window. The
// upload link became the bottom row's Upload button, as on a phone.

export function DesktopCaptureNote({
  hidden,
  onSwitchCamera,
  tooBright,
}: {
  /** Kept in place but not shown (the turn-over), so nothing moves when it ends. */
  hidden: boolean;
  /** Opens the next camera with colour; null when there is none to open. */
  onSwitchCamera: (() => void) | null;
  tooBright: boolean;
}) {
  const t = useText();
  if (onSwitchCamera && !hidden) {
    return (
      <button
        type="button"
        onClick={onSwitchCamera}
        className={cn(
          'pointer-events-auto flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black',
          GLASS_CLASSES,
        )}
      >
        <SwitchCamera size={18} aria-hidden />
        {t('general.camera.switch')}
      </button>
    );
  }
  return (
    <p
      aria-live="polite"
      aria-hidden={hidden || undefined}
      className={cn(
        'flex max-w-full items-center gap-2 rounded-full px-4 text-center text-[13px] font-medium',
        GLASS_CLASSES,
        hidden && 'invisible',
      )}
      style={{
        lineHeight: `${DESKTOP_NOTE_LINE_HEIGHT}px`,
        paddingTop: DESKTOP_NOTE_PADDING_V,
        paddingBottom: DESKTOP_NOTE_PADDING_V,
        color: tooBright ? IMMERSIVE_GLASS.text : IMMERSIVE_GLASS.caption,
      }}
    >
      {tooBright && <CircleAlert size={16} color={WARNING_COLOUR} className="shrink-0" aria-hidden />}
      <span className="line-clamp-2 min-w-0">
        {t(tooBright ? 'uploadDocument.camera.tooBright' : 'uploadDocument.camera.autoCaption')}
      </span>
    </p>
  );
}
