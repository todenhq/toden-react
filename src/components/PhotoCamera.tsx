'use client';

import { recordJourneyEvent } from '../lib/step-log';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Upload } from './icons';
import { Button } from './ui/button';
import { CameraPermissionPrimer } from './CameraPermissionPrimer';
import { PhotoOverlay } from './viewfinder/PhotoOverlay';
import type { CameraChoice } from './viewfinder/CameraChooser';
import { BackButton, TopBar } from './viewfinder/ImmersiveControls';
import { useImmersiveClose, useSetImmersiveCapture } from './immersive-capture';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { useCamera } from '../hooks/useCamera';
import { useCameraPrimer } from '../hooks/useCameraPrimer';
import { useTorch } from '../hooks/useTorch';
import { useLightLevel } from '../hooks/useLightLevel';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useText } from '../i18n';
import { documentCaptureSize, isFrontFacingStream } from '../lib/capture-settings';
import { hasNoWebcam, isDesktopDevice } from '../lib/device';
import { safeReportError } from '../lib/errors';
import { useModalSurface } from '../lib/modal-surface';
import { inlineLayout } from '../lib/inline-layout';
import {
  PHOTO_COPY,
  browserCanvas,
  browserStillEnvironment,
  encodeStill,
  handlePhotoCameraKey,
  photoCameraExits,
  photoHint,
  photoLightHint,
  shutterMark,
  stillFile,
  takeFrozenPhoto,
} from '../lib/photo-mode';
import { cn } from '../lib/utils';
import { fromAlertDialog } from '../lib/leave-confirm';
import { VerificationError } from '../types/verification';

// ─── "Take a photo" inside the SDK ──────────────────────────────────────────
//
// The document camera's look, minus the scanning (lib/photo-mode.ts). Used
// where the flow wants a plain photo (a proof of address, a supporting
// document, the entrance) and used to hand over to a file input with
// `capture`, which opens a camera on a phone only: on a desktop it was a file
// chooser.
//
// It takes the whole surface, as the scan does (setImmersiveCapture hides the
// modal's header): on a phone the camera covers the screen; on a desktop it
// fills the SDK window, made taller for it, with the document camera's desktop
// layout (user, 2026-12-11: every camera works like the document camera). The
// controls are the document camera's own (PhotoOverlay), the camera chooser
// included, and the camera picked there is the one the scan remembers for the
// session (lib/camera-choice.ts). The desktop keeps its header for the primer
// and a camera that cannot run.
//
// The caller renders it while open and hides its own content underneath (see
// hooks/usePhotoCamera.ts). The photo comes back as the File the step's file
// input would have given, so the step's own checks and upload run unchanged.
//
// Mirrors the React Native SDK's components/PhotoCamera.tsx.

export interface PhotoCameraProps {
  /** What is being photographed, in the top row's centre pill. */
  title: string;
  /** An optional neutral instruction under the top row. */
  instruction?: string | null;
  /** The photo's file name (lib/photo-mode.ts photoFileName). */
  fileName: string;
  /** The still, as a JPEG File. The camera has already closed. */
  onPhoto: (file: File) => void;
  /** Hide the camera; back, close, upload and a photo all use it. */
  onDismiss: () => void;
  /** The step's own file chooser, in the bottom row. Left out where the workflow wants the camera. */
  onUpload?: (() => void) | null;
  /** The way out when the camera cannot run (denied, none). Defaults to `onUpload`. */
  onUploadInstead?: (() => void) | null;
}

export function PhotoCamera(p: PhotoCameraProps) {
  const desktop = useMemo(() => isDesktopDevice(), []);
  const setImmersiveCapture = useSetImmersiveCapture();
  const surface = useModalSurface();
  const flowClose = useImmersiveClose();
  const rootRef = useRef<HTMLElement | null>(null);
  // Desktop: whether the camera has the window (not while priming or failed).
  const [windowed, setWindowed] = useState(false);

  const { back, close } = photoCameraExits({ dismiss: p.onDismiss, flowClose });
  const leaveThen = (then: (() => void) | null | undefined) =>
    then
      ? () => {
          p.onDismiss();
          then();
        }
      : null;
  const upload = leaveThen(p.onUpload);
  const uploadInstead = leaveThen(p.onUploadInstead === undefined ? p.onUpload : p.onUploadInstead);

  // The camera takes the surface, so the header goes, as for the scan: always
  // on a phone, and on a desktop once the camera runs.
  const takesSurface = desktop ? windowed : true;
  useEffect(() => {
    setImmersiveCapture(takesSurface);
    return () => setImmersiveCapture(false);
  }, [takesSurface, setImmersiveCapture]);

  // Esc is back, and must not reach the dialog, whose Esc closes the flow:
  // listened for on the window's capture phase, ahead of the dialog's.
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Escape in "Leave verification?" over the camera is that question's.
      if (fromAlertDialog(event)) return;
      handlePhotoCameraKey(event, () => backRef.current());
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Focus moves to the camera as it opens.
  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  const body = (
    <PhotoCameraBody
      desktop={desktop}
      onWindowed={setWindowed}
      title={p.title}
      hint={photoHint(p.instruction)}
      fileName={p.fileName}
      onPhoto={(file) => {
        p.onDismiss();
        p.onPhoto(file);
      }}
      onBack={back}
      onClose={close}
      onUpload={upload}
      onUploadInstead={uploadInstead}
    />
  );

  if (desktop) {
    return (
      <section
        ref={rootRef}
        tabIndex={-1}
        aria-label={p.title}
        className={cn('outline-none', windowed ? 'flex min-h-0 flex-1 flex-col' : 'space-y-3')}
      >
        {body}
      </section>
    );
  }
  const sheet = (
    <section
      ref={rootRef}
      tabIndex={-1}
      aria-label={p.title}
      className={cn('inset-0 z-50 flex flex-col bg-black outline-none', surface ? 'absolute' : 'fixed')}
    >
      {body}
    </section>
  );
  return surface ? createPortal(sheet, surface) : sheet;
}

interface BodyProps {
  desktop: boolean;
  /** Desktop: told whether the camera fills the window (PhotoCamera hides the header for it). */
  onWindowed: (windowed: boolean) => void;
  title: string;
  hint: string | null;
  fileName: string;
  onPhoto: (file: File) => void;
  onBack: () => void;
  onClose: (() => void) | null;
  onUpload: (() => void) | null;
  onUploadInstead: (() => void) | null;
}

/** The scan's permission handling, then the camera. */
function PhotoCameraBody(p: BodyProps) {
  const config = useVerificationConfig();
  const t = useText();
  const primaryColor = config.appearance?.primaryColor ?? '#5645F5';

  // No camera at all (a desktop without a webcam, or no camera API): say so
  // rather than prime a prompt that can only fail.
  const [device, setDevice] = useState<'checking' | 'present' | 'none'>('checking');
  const noCameraApi = typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia;
  useEffect(() => {
    if (noCameraApi) {
      setDevice('none');
      recordJourneyEvent('camera_unavailable', 'not_found');
      return undefined;
    }
    let live = true;
    void hasNoWebcam().then((none) => {
      if (!live) return;
      setDevice(none ? 'none' : 'present');
      if (none) recordJourneyEvent('camera_unavailable', 'not_found');
    });
    return () => {
      live = false;
    };
  }, [noCameraApi]);

  const primerStatus = useCameraPrimer();
  const [primed, setPrimed] = useState(false);
  const needsPrimer = device === 'present' && primerStatus === 'needed' && !primed;
  const allowed = device === 'present' && (primerStatus === 'granted' || primed);
  const camera = useCamera({
    facingMode: 'environment',
    enabled: allowed,
    resolution: documentCaptureSize(),
    // The document camera's "Select camera" pick, kept for the session and
    // shared with it (lib/camera-choice.ts).
    rememberChoice: true,
  });
  const cameraChoice: CameraChoice = {
    cameras: camera.cameras,
    currentId: camera.currentCameraId,
    onChoose: camera.chooseCamera,
  };
  const torch = useTorch(camera.stream);
  // The document camera's light warning, in place of the instruction while
  // the light is wrong. It only warns: the shutter still takes the photo.
  const { level: lightLevel } = useLightLevel(camera.videoRef, allowed && camera.isReady);
  const lit = photoLightHint(lightLevel, p.hint, t);
  // A webcam's preview is mirrored, as the scan's is; the photo is not.
  const mirror = isFrontFacingStream(camera.stream);

  // A denied camera is reported to onError once, as the scan reports it.
  const reportedRef = useRef(false);
  useEffect(() => {
    if (camera.permissionDenied && !reportedRef.current) {
      reportedRef.current = true;
      safeReportError(
        config.onError,
        new VerificationError(
          'camera_permission_denied',
          'Camera access is required to take this photo. Please allow camera access to continue.',
        ),
      );
    }
    if (!camera.permissionDenied) reportedRef.current = false;
  }, [camera.permissionDenied, config]);

  // The shutter is never disabled; this drops a second tap while the first
  // still is being taken, so two captures never contend for the camera.
  const capturingRef = useRef(false);
  // The frame at the press, drawn over the feed in the same tick (user,
  // 2026-12-12: "I was left stuck thinking ... if I should take the document
  // away or keep holding it"). It is the photo; encoding it is all that is
  // left, behind it, then the step shows it while it uploads.
  const [frozen, setFrozen] = useState<HTMLCanvasElement | null>(null);
  const [mark, setMark] = useState(0);
  const reduceMotion = usePrefersReducedMotion();
  // A photo finished after the camera was left (back, close) is dropped.
  const liveRef = useRef(true);
  useEffect(() => {
    liveRef.current = true;
    return () => {
      liveRef.current = false;
    };
  }, []);
  const capture = async () => {
    const video = camera.videoRef.current;
    if (!video || !camera.isReady || capturingRef.current) return;
    const taking = takeFrozenPhoto({
      video,
      createCanvas: browserCanvas,
      encode: (frame) => encodeStill(browserStillEnvironment(), frame, frame.width, frame.height),
      frozen: (frame) => {
        capturingRef.current = true;
        setFrozen(frame);
        setMark((n) => n + 1);
        // The success tap, where the browser has one (as the liveness step's).
        navigator.vibrate?.(20);
      },
      photo: (blob) => {
        if (liveRef.current) p.onPhoto(stillFile(blob, p.fileName));
      },
      // A failed shutter gives the live feed back: the person can tap again.
      failed: () => {
        if (liveRef.current) setFrozen(null);
      },
    });
    if (!taking) return;
    try {
      await taking;
    } finally {
      capturingRef.current = false;
    }
  };

  // Once the frame is frozen the line says the photo is taken, so nobody
  // wonders whether to keep holding the document.
  const shown = frozen ? { hint: t(PHOTO_COPY.taken), tone: 'ready' as const } : lit;

  const unavailable = device === 'none' || (!!camera.error && !camera.permissionDenied);
  const failed = unavailable || camera.permissionDenied;
  // A desktop's camera takes the window as it opens, as the document
  // camera's does (its spinner shows in the window the feed is about to
  // fill); the primer and a camera that cannot run keep the header.
  const windowed = p.desktop && device !== 'none' && !needsPrimer && !failed;
  const immersive = !p.desktop || windowed;
  const { onWindowed } = p;
  useEffect(() => {
    onWindowed(windowed);
  }, [windowed, onWindowed]);

  // Before the camera runs: the scan's primer, with the camera's way back.
  if (needsPrimer && !failed) {
    return immersive ? (
      <div className="relative flex min-h-0 flex-1 flex-col bg-background">
        <div
          className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto px-6"
          style={{ paddingTop: 'calc(env(safe-area-inset-top) + 76px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}
        >
          <CameraPermissionPrimer onGrant={() => setPrimed(true)} />
        </div>
        <TopBar onBack={p.onBack} documentLabel={p.title} onClose={p.onClose} />
      </div>
    ) : (
      <>
        <CameraPermissionPrimer onGrant={() => setPrimed(true)} />
        <Button variant="outline" className="w-full" onClick={p.onBack}>
          {t('common.back')}
        </Button>
      </>
    );
  }

  return (
    <div
      className={cn(
        'relative bg-black',
        immersive ? 'min-h-0 flex-1 overflow-hidden' : 'overflow-hidden rounded-xl',
        // The document camera's desktop window: a floor on its height, since
        // everything over the camera is positioned (DocumentCaptureStep).
        windowed && 'xl:min-h-[min(720px,86vh)]',
      )}
      style={immersive ? undefined : { aspectRatio: '16/10' }}
    >
      {allowed && (
        <video
          ref={camera.videoRef}
          autoPlay
          playsInline
          muted
          className={cn(
            'h-full w-full object-cover',
            // The window's height is only a floor, which a percentage height cannot resolve against.
            windowed && 'absolute inset-0',
            mirror && 'transform-[scaleX(-1)]',
          )}
        />
      )}

      {frozen && (
        <FrozenFrame canvas={frozen} mirror={mirror} />
      )}

      {camera.isReady && !failed && (
        <PhotoOverlay
          title={p.title}
          hint={shown.hint}
          hintTone={shown.tone}
          onCapture={() => void capture()}
          onBack={p.onBack}
          onClose={p.onClose}
          onUpload={p.onUpload}
          cameraChoice={cameraChoice}
          hasTorch={torch.hasTorch}
          torch={torch.torch}
          onToggleTorch={torch.toggleTorch}
          primaryColor={primaryColor}
        />
      )}

      {mark > 0 && frozen && <ShutterMark key={mark} kind={shutterMark(reduceMotion)} />}

      {!camera.isReady && !failed && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-white border-t-transparent" />
        </div>
      )}

      {failed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 p-6 text-center text-white">
          {camera.permissionDenied ? (
            <>
              <p className="text-sm font-medium">{t('uploadDocument.camera.denied')}</p>
              <p className="text-xs text-white/80">{t('uploadDocument.camera.deniedHint')}</p>
            </>
          ) : (
            <p className="text-sm">{device === 'none' ? t(PHOTO_COPY.noCamera) : camera.error}</p>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            {!noCameraApi && (
              <Button
                variant="outline"
                size="sm"
                // A listing before permission can miss a camera: asking is the real test.
                onClick={() => (device === 'none' ? setDevice('present') : camera.restart('environment'))}
                className="border-white/30 text-white"
              >
                {t('uploadDocument.tryAgain')}
              </Button>
            )}
            {p.onUploadInstead && (
              <Button
                variant="outline"
                size="sm"
                onClick={p.onUploadInstead}
                className="gap-1 border-white/30 text-white"
              >
                <Upload className="h-3.5 w-3.5" /> {t('uploadDocument.camera.uploadInstead')}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Until the controls are up, the way back (and out) is still there. */}
      {(!camera.isReady || failed) &&
        (immersive ? (
          <TopBar onBack={p.onBack} documentLabel={p.title} onClose={p.onClose} />
        ) : (
          <BackButton
            onClick={p.onBack}
            size={inlineLayout(0).topRowHeight}
            className="absolute z-20"
            style={{ top: inlineLayout(0).edge, insetInlineStart: inlineLayout(0).edge }}
          />
        ))}
    </div>
  );
}

/** The frame taken at the shutter, laid over the feed as the feed is drawn (cover, mirrored alike). */
function FrozenFrame({ canvas, mirror }: { canvas: HTMLCanvasElement; mirror: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    canvas.className = cn('h-full w-full object-cover', mirror && 'transform-[scaleX(-1)]');
    canvas.setAttribute('aria-hidden', 'true');
    el.replaceChildren(canvas);
    return () => {
      if (canvas.parentNode === el) el.removeChild(canvas);
    };
  }, [canvas, mirror]);
  return <div ref={box} data-photo-frozen className="pointer-events-none absolute inset-0 bg-black" />;
}

/**
 * The shutter over the frozen frame: the white flash, or with reduced motion
 * no flash but a dim veil fading in (lib/photo-mode shutterMark).
 */
function ShutterMark({ kind }: { kind: 'flash' | 'fade' }) {
  const veil = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = veil.current;
    if (kind !== 'fade' || !el) return;
    if (typeof el.animate === 'function') el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out', fill: 'forwards' });
    else el.style.opacity = '1';
  }, [kind]);
  return kind === 'flash' ? (
    <div aria-hidden="true" data-shutter-mark="flash" className="pointer-events-none absolute inset-0 z-10 bg-white animate-capture-flash" />
  ) : (
    <div
      ref={veil}
      aria-hidden="true"
      data-shutter-mark="fade"
      className="pointer-events-none absolute inset-0 z-10"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.3)', opacity: 0 }}
    />
  );
}
