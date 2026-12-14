'use client';

import { Camera } from '../icons';
import { useText } from '../../i18n';
import { TopBar } from './ImmersiveControls';
import { BottomBar, HintPill } from './ImmersiveBottomBar';
import { CameraChooser, type CameraChoice } from './CameraChooser';
import { SIDE_BUTTON_SIZE, hintTop, safeTop } from '../../lib/immersive-layout';
import type { HintTone } from './immersive-glass';
import { PHOTO_COPY, PHOTO_SHUTTER } from '../../lib/photo-mode';

// Everything drawn over the photo camera (components/PhotoCamera.tsx): the
// document camera's own controls (ImmersiveOverlay), on a phone and in the
// desktop window alike, and nothing that scans. No guide, no sample document,
// no detection and no gate: the shutter is always enabled.
//
//   top bar     back, the title pill, the flow's close
//   under it    the instruction, or the light warning while the light is wrong
//   bottom row  Switch camera (captioned, with two cameras or more), the
//               shutter, then Upload (captioned) and the torch where there is one
//
// The bottom row is the document camera's desktop row (user, 2026-12-11: every
// camera has its controls), on a phone as well, so the close stays in the top
// bar there too.
//
// Mirrors the React Native SDK's components/viewfinder/PhotoViewfinder.tsx.

export interface PhotoOverlayProps {
  /** What is being photographed, in the top row's centre pill. */
  title: string;
  /** The neutral instruction under the top row; null for none. */
  hint: string | null;
  /** The instruction's tone: `warning` for the light warning (photoLightHint). */
  hintTone?: HintTone;
  onCapture: () => void;
  /** Closes only the camera. */
  onBack: () => void;
  /** The flow's own close; null draws no X. */
  onClose: (() => void) | null;
  /** The step's file chooser; null draws no Upload. */
  onUpload: (() => void) | null;
  /** The cameras to choose between (CameraChooser), as the document camera offers them. */
  cameraChoice: CameraChoice | null;
  hasTorch: boolean;
  torch: boolean;
  onToggleTorch: () => void;
  primaryColor: string;
}

export function PhotoOverlay(p: PhotoOverlayProps) {
  const t = useText();
  return (
    <>
      <TopBar onBack={p.onBack} documentLabel={p.title} onClose={p.onClose} />
      {p.hint && (
        <div
          className="pointer-events-none absolute inset-x-0 z-20 flex justify-center"
          style={{ top: safeTop(hintTop(0)) }}
        >
          <HintPill hint={p.hint} tone={p.hintTone ?? 'neutral'} primaryColor={p.primaryColor} maxWidth="88%" />
        </div>
      )}
      <BottomBar
        // Captioned with its name, already in every language, as on the
        // document camera's desktop window.
        start={<CameraChooser choice={p.cameraChoice} size={SIDE_BUTTON_SIZE} caption={t('general.camera.switch')} />}
        onUpload={p.onUpload}
        onCapture={p.onCapture}
        busy={PHOTO_SHUTTER.busy}
        progress={PHOTO_SHUTTER.progress}
        blockedReason={PHOTO_SHUTTER.blockedReason}
        hasTorch={p.hasTorch}
        torch={p.torch}
        onToggleTorch={p.onToggleTorch}
        primaryColor={p.primaryColor}
        shutterIcon={Camera}
        shutterLabel={t(PHOTO_COPY.shutter)}
        uploadHint={t(PHOTO_COPY.uploadHint)}
      />
    </>
  );
}
