"use client";

import React, { useState, useRef, useCallback, useEffect, useMemo, useContext } from "react";
import { LeaveQuestionOpenContext } from "../components/leave-question";
import {
	Upload,
	RotateCcw,
	Check,
	Loader2,
	TriangleAlert,
	ImageUp,
	SwitchCamera,
} from '../components/icons';
import { StepHeader } from "../components/StepHeader";
import { useReopenEmptyCheck } from "../hooks/useReopenEmptyCheck";
import { ReadyPrimer } from "../components/ReadyPrimer";
import { StepFooter } from "../components/step-footer-slot";
import { documentReady } from "../components/ready-primer-content";
import { ImageCropper } from "../components/ImageCropper";
import { DocumentFrontPreview, DocumentReview } from "./DocumentReview";
import { Button } from "../components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "../components/ui/alert";
import { CameraPermissionPrimer } from "../components/CameraPermissionPrimer";
import { PhoneCaptureOffer } from "../components/PhoneCaptureOffer";
import { useVerificationContext } from "../context/VerificationContext";
import { useVerificationConfig } from "../context/VerificationConfigContext";
import { stepAfterCapture } from "../lib/post-capture";
import { multiIdPlan } from "../lib/multi-id";
import { captureLegIdType, livenessRunsFor } from "../lib/liveness-step";
import { useCamera } from "../hooks/useCamera";
import { useSilentCapture } from "../hooks/useSilentCapture";
import { DOCUMENT_FRAME_DELAY_MS } from "../lib/silent-capture";
import { useCameraPrimer } from "../hooks/useCameraPrimer";
import {
	useDocumentDetection,
	STABILITY_DURATION_MS,
	type CardBounds,
} from "../hooks/useDocumentDetection";
import { useFaceWatch } from "../hooks/useFaceWatch";
import { useImageCompress } from "../hooks/useImageCompress";
import { useTorch } from "../hooks/useTorch";
import { useViewAspect } from "../hooks/useViewAspect";
import { useCheckPassedHold } from "../hooks/useCheckPassedHold";
import { ImmersiveOverlay } from "../components/viewfinder/ImmersiveOverlay";
import { BackButton, CloseButton } from "../components/viewfinder/ImmersiveControls";
import { documentHintIsAction, immersiveHintTone } from "../components/viewfinder/immersive-glass";
import { SIDE_MARGIN, safeTop, topBarTop } from "../lib/immersive-layout";
import { DesktopCaptureNote } from "../components/viewfinder/DesktopCaptureNote";
import type { CameraChoice } from "../components/viewfinder/CameraChooser";
import { CAPTURED_TICK_MS } from "../components/viewfinder/CapturedTick";
import { useImmersiveClose, useSetImmersiveCapture } from "../components/immersive-capture";
import { isDesktopDevice } from "../lib/device";
import {
	documentCropRect,
	documentGuideAspect,
	type GuideBand,
} from "../lib/document-guide";
import { documentCropGuide, onScreenGuideAspect, turnsDocument } from "../lib/document-turn";
import { bleedCropRect, coverVisibleRegion } from "../lib/document-corners";
import { CORNER_HINTS, withCornerGuidance } from "../lib/document-hints";
import { cropVideoFrame } from "../lib/video-crop";
import {
	emptyRecordingCaptures,
	isCurrentCapture,
	MIN_RECORDED_MS,
	recordingShortBy,
	recordingSideOf,
	renewCapture,
} from "../lib/document-recordings";
import { shortDocumentLabel } from "../lib/document-label";
import { specimenTitle } from "../lib/document-specimen";
import { regionCountryName } from "../lib/regions";
import { useFlowLanguage } from "../i18n/useFlowLanguage";
import { TurnOverPrompt } from "../components/viewfinder/TurnOverPrompt";
import type { DocumentSpecimenSubject } from "../components/viewfinder/DocumentGhost";
import {
	afterDocumentCapture,
	documentCaptureMethods,
	recordsDocumentAudio,
	type DocumentSideSource,
} from "../lib/document-capture-methods";
import { useDocumentMicrophone } from "../hooks/useDocumentMicrophone";
import { DocumentHandover } from "./DocumentHandover";
import { DocumentUploadPanel } from "./DocumentUploadPanel";
import { SampleDocumentAction, type PickedSample } from "../components/SampleDocumentAction";
import { isPassportIdType } from "../lib/sample-documents";
import { DocumentCaptureWarning } from "./DocumentCaptureWarning";
import { useDocumentCaptureCheck } from "./use-document-capture-check";
import {
	canSwitchDocumentCountry,
	issuerIsOffered,
	wrongCountryIssuer,
	type CaptureSide,
} from "../lib/document-capture-check";
import { applicantCountryOptions } from "../lib/business-application";
import {
	DocumentFramingGate,
	documentBoxFrom,
	documentBoxInView,
	documentHintText,
	type DocumentGuidance,
} from "../lib/document-framing-gate";
import { useLightLevel } from "../hooks/useLightLevel";
import { useCameraColour } from "../hooks/useCameraColour";
import { primeSpeech } from "../liveness/speech";
import { withRetry } from "../lib/retry";
import { mapToVerificationError, safeReportError } from "../lib/errors";
import { VerificationError } from "../types/verification";
import { cn } from "../lib/utils";
import {
	documentCaptureSize,
	DOCUMENT_IMAGE_QUALITY,
	DOCUMENT_VIDEO_BITRATE,
	createVideoRecorder,
	isFrontFacingStream,
	logCaptureSize,
} from "../lib/capture-settings";
import { verifiedIdsFromState } from '../lib/supporting-documents';
import { useText } from "../i18n";
import { captureRejectedDetail, journeyUpload } from "../lib/journey";
import { captureUploadOptions, rememberCaptureSource } from "../lib/document-capture-source";
import { liveCaptureMetadata, readFileMetadata, type FileMetadataValues } from "../lib/file-metadata";
import { recordCountryChoice, recordJourneyEvent } from "../lib/step-log";
import { isBusinessFlow } from "../lib/business";
import { countryOnIdStep } from "../lib/id-selection-layout";
import type { AnyCountry, VerificationStep } from "../types/config";
import { useRestoredDocumentSides } from "../hooks/useRestoredDocumentSides";
import { useUploadErrorSheet } from "../components/UploadErrorSheet";

// Scan phases:
//   front         — camera open for front side
//   front-preview — review front image before proceeding to back
//   back          — camera open for back side
//   review        — both images shown, ready to upload and proceed
type ScanPhase = "front" | "front-preview" | "back" | "review";

// State driving the post-capture zoom-crop animation. `snapshot` is the frozen
// full live frame; `bounds` is the detected card rectangle in full video-pixel
// coordinates; `captured` is the final cropped still to commit when done.
interface CaptureZoomState {
	snapshot: string;
	videoW: number;
	videoH: number;
	bounds: CardBounds;
	mirror: boolean;
	captured: string;
}

/** Respect the user's reduced-motion preference — skip the zoom animation. */
function prefersReducedMotion(): boolean {
	return (
		typeof window !== "undefined" &&
		typeof window.matchMedia === "function" &&
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	);
}

/**
 * Grab the current video frame as a JPEG data URL (downscaled for memory; the
 * reported `w`/`h` are the FULL video dimensions so detected card bounds map
 * correctly onto it).
 */
function grabFrameSnapshot(
	video: HTMLVideoElement,
): { url: string; w: number; h: number } | null {
	const vw = video.videoWidth;
	const vh = video.videoHeight;
	if (vw === 0 || vh === 0) return null;
	const maxW = 1280;
	const scale = vw > maxW ? maxW / vw : 1;
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(vw * scale);
	canvas.height = Math.round(vh * scale);
	const ctx = canvas.getContext("2d");
	if (!ctx) return null;
	ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
	return { url: canvas.toDataURL("image/jpeg", 0.82), w: vw, h: vh };
}

/** After a tap the person knows what is next. With the review screen off nothing
 *  was tapped, so this is their time to read it and turn the document over:
 *  shorter, and the camera shoots the same side twice. */
/** The error codes of a failed send, which open the upload error sheet. */
const UPLOAD_SHEET_CODES: ReadonlySet<string> = new Set(["upload_failed", "network_error"]);

const FLIP_TAPPED_MS = 1500;
const FLIP_UNTAPPED_MS = 5000;

export function DocumentCaptureStep() {
	// No ID picked on a multi-ID run: the last ID is reopened, before paint,
	// rather than an empty capture with every ID ticked.
	const emptyCheck = useReopenEmptyCheck();
	return emptyCheck ? null : <DocumentCapture />;
}

function DocumentCapture() {
	const { state, dispatch } = useVerificationContext();
	const config = useVerificationConfig();
	const t = useText();
	const { code: language } = useFlowLanguage();

	// How the user may supply each side: scanned live with the camera, picked
	// from the device (gallery / file picker / drag-and-drop), or either. Both
	// default on, and the pair is resolved in one place so a config with both
	// switched off still keeps the camera (see document-capture-methods.ts).
	const { scan: allowScan, upload: allowUpload } = documentCaptureMethods(config);
	// Upload-only (`allowDocumentScan: false`): this step never starts the
	// camera. No primer, no viewfinder, no recording: each side is a photo the
	// user picks, run through the same crop, compress and upload path.
	const uploadOnly = !allowScan;

	// Label + scan sides come from the resolved definition — the curated local
	// entry when one exists, else the server-supplied metadata (Global
	// Documents: any ISO country).
	const idTypeDef = state.selectedIdType
		? config.getIdTypeDefinition(state.selectedIdType)
		: null;
	const idTypeLabel =
		idTypeDef?.label ?? state.selectedIdType ?? t("uploadDocument.documentFallback");
	// What the step calls it: "Passport", not "International Passport".
	const documentName = shortDocumentLabel(state.selectedIdType, idTypeLabel, t);

	const scanSides = idTypeDef?.scanSides ?? "front_only";
	const isTwoSided = scanSides === "front_and_back";

	const initialPhase = (): ScanPhase => {
		if (isTwoSided) {
			if (!state.documentFrontImage) return "front";
			if (!state.documentBackImage) return "front-preview";
			return "review";
		}
		return state.documentFrontImage ? "review" : "front";
	};

	const [phase, setPhase] = useState<ScanPhase>(initialPhase);
	const [frontPreview, setFrontPreview] = useState<string | null>(
		state.documentFrontImage,
	);
	const [backPreview, setBackPreview] = useState<string | null>(
		state.documentBackImage,
	);
	// Opened with upload ids and no photos (a resume, or an earlier multi-ID
	// check stepped back into): the sides are fetched back and the step opens
	// on its review with them, the camera held back meanwhile
	// (hooks/useRestoredDocumentSides.ts). A side that cannot be had leaves the camera.
	const [openedWithoutPhoto] = useState(() => !state.documentFrontImage);
	const { restoring } = useRestoredDocumentSides(openedWithoutPhoto, isTwoSided);
	const restoreSeenRef = useRef(false);
	if (restoring) restoreSeenRef.current = true;
	useEffect(() => {
		if (!restoreSeenRef.current || restoring || frontPreview || phase !== "front" || !state.documentFrontImage) return;
		restoreSeenRef.current = false;
		setFrontPreview(state.documentFrontImage);
		setBackPreview(state.documentBackImage);
		setPhase(isTwoSided && !state.documentBackImage ? "front-preview" : "review");
	}, [restoring, frontPreview, phase, isTwoSided, state.documentFrontImage, state.documentBackImage]);
	const [showFlipBanner, setShowFlipBanner] = useState(false);
	const flipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	useEffect(
		() => () => {
			if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
		},
		[],
	);
	const [isUploading, setIsUploading] = useState(false);
	// Whether the uploaded photos can be read, asked before moving on.
	const {
		problems: captureProblems,
		setProblems: setCaptureProblems,
		clear: clearCaptureCheck,
		check: checkCapture,
	} = useDocumentCaptureCheck();
	const [uploadError, setUploadError] = useState<string | null>(null);
	// A failed send of the sides opens the upload error sheet; the inline
	// error stays under the review (components/UploadErrorSheet.tsx).
	const uploadErrorSheet = useUploadErrorSheet();
	// The latest handleContinue, so the sheet's Try again sends the sides as they are now.
	const continueRef = useRef<() => Promise<void>>(async () => undefined);
	// How each side's photo arrived. A restored photo has no source, so coming
	// back to this step always shows the review.
	const sourcesRef = useRef<{ front: DocumentSideSource; back: DocumentSideSource }>({
		front: null,
		back: null,
	});
	// The review is switched off and a scan is moving straight on. The review
	// comes back the moment there is something to do: see `showHandover`.
	const [handingOver, setHandingOver] = useState(false);
	const handoverStartedRef = useRef(false);
	const checkPassed = useCheckPassedHold();
	// "Upload failed. Retrying (n/total)…" surfaced while a transient upload retries.
	const [retryInfo, setRetryInfo] = useState<{
		attempt: number;
		total: number;
	} | null>(null);
	const [cropperSrc, setCropperSrc] = useState<string | null>(null);
	const [pauseForCrop, setPauseForCrop] = useState(false);
	// While set, a short "zoom-crop" animation plays over the viewport: the frozen
	// live frame zooms onto the detected document before the cropped still is
	// shown — instead of hard-cutting to a tight, zoomed crop. Cleared on finish.
	const [captureZoom, setCaptureZoom] = useState<CaptureZoomState | null>(null);
	const fileInputRef = useRef<HTMLInputElement | null>(null);
	// True between opening the OS file picker and a file actually being chosen.
	// Used to detect a cancelled picker (window refocuses with no file) so we can
	// restore the camera instead of leaving a collapsed, empty screen.
	const uploadPendingRef = useRef(false);
	// The camera's last frame, held still behind the OS picker while it is open,
	// so "Upload instead" goes straight to the picker with no screen of its own
	// (user, 2026-12-11). Null when there was no frame to hold.
	const [pickerFrame, setPickerFrame] = useState<string | null>(null);

	// Video recording refs — one recorder per camera session.
	// The "side" of each recording is captured at start time so the onstop
	// handler dispatches to the correct slot (front vs back).
	const recorderRef = useRef<MediaRecorder | null>(null);
	const recordingSideRef = useRef<"front" | "back" | null>(null);
	// When the side's recording began, and whether it has run long enough for
	// its photo to be taken (lib/document-recordings.ts). True while nothing is
	// recording, so a browser without a recorder is never kept waiting.
	const recordingStartedAtRef = useRef<number | null>(null);
	const [recordedEnough, setRecordedEnough] = useState(true);
	const [holdingShutter, setHoldingShutter] = useState(false);
	// The side just taken: its tick shows in the frame for a moment before the
	// flow moves on, and is announced (viewfinder/CapturedTick.tsx; 2026-12-02,
	// as the mobile SDKs). Auto-capture and the shutter wait while it shows.
	const [captured, setCaptured] = useState<"front" | "back" | null>(null);
	const capturedTimerRef = useRef<number | null>(null);

	// Every camera surface below (the primers, the stream, detection, the light
	// meter, immersive mode, recording) gates on this, so upload-only keeps them
	// all switched off by never letting it become true.
	const cameraActive =
		allowScan && (phase === "front" || phase === "back") && !pauseForCrop && !restoring;

	// Show an "Allow camera access" primer before the OS prompt (Stripe-style),
	// unless the camera is already granted. The camera only starts — and thus the
	// OS prompt only fires — once the user taps "Grant access".
	const primerStatus = useCameraPrimer();
	const [primed, setPrimed] = useState(false);
	// "Here's what happens next" gate — shown once before the camera opens, so
	// the viewfinder never appears unannounced. The permission primer (and the
	// OS prompt behind it) follows only after the user says they're ready.
	const [ready, setReady] = useState(false);
	const showReadyPrimer = cameraActive && !ready;
	const needsPrimer = cameraActive && ready && primerStatus === "needed" && !primed;
	// "Now turn it over", played IN the camera's frame: the frame's own sample
	// turns from the front to the back where it stands (DocumentGhost), and the
	// camera keeps running from the front to the back. It used to stop
	// at the shutter, show the turn-over in a layout of its own (with the step's
	// header back above it), then start again behind a spinner once the turn-over
	// ended: the camera read as ending and starting again, and the screen moved
	// twice (user, 2026-11-18). Only on the camera path, with the camera
	// already allowed; otherwise the turn-over stands on its own as before.
	const turningOver =
		showFlipBanner &&
		allowScan &&
		!pauseForCrop &&
		ready &&
		(primerStatus === "granted" || primed);
	// The camera's box is on screen: a side being scanned, or the turn-over
	// between the two.
	const cameraSurface = cameraActive || turningOver;
	// The viewfinder is genuinely on screen — not merely "the camera phase".
	// The primers occupy the same space without a guide, so anything that
	// steps aside for the viewfinder must test this, not `cameraActive`, or it
	// disappears behind a panel that never replaced it.
	const viewfinderVisible = cameraSurface && !showReadyPrimer && !needsPrimer;

	// Document capture runs at a higher resolution than liveness so the still
	// image stays sharp enough for OCR (see capture-settings.ts). The video is
	// kept small via the bitrate + frame-rate caps, not by lowering resolution.
	const cameraAllowed = cameraSurface && ready && (primerStatus === "granted" || primed);
	// Sound on the clip. Answered before the camera opens, because a recording
	// cannot gain a track once it has started. Refused costs the sound alone.
	const wantsAudio = recordsDocumentAudio(config);
	const microphone = useDocumentMicrophone(wantsAudio && cameraAllowed);
	const microphoneRef = useRef(microphone.stream);
	microphoneRef.current = microphone.stream;
	const camera = useCamera({
		facingMode: "environment",
		enabled: cameraAllowed && (!wantsAudio || microphone.settled),
		resolution: documentCaptureSize(),
		// The camera picked from "Select camera" opens first next time (lib/camera-choice.ts).
		rememberChoice: true,
	});
	const cameraChoice: CameraChoice = {
		cameras: camera.cameras,
		currentId: camera.currentCameraId,
		onChoose: camera.chooseCamera,
	};
	// The element the video renders into with `object-fit: cover`. Measured at
	// capture time so the shutter can crop to the guide the user framed against
	// (see documentCropRect) instead of storing the whole sensor frame.
	const viewportRef = useRef<HTMLDivElement | null>(null);
	// The desktop layout of the camera (ImmersiveOverlay `desktop`). Decided
	// once: a window resized mid-capture keeps the layout it opened with.
	const desktopCamera = useMemo(() => isDesktopDevice(), []);
	// A card, a squarer passport page or a longer NIN slip (lib/document-guide.ts),
	// as the document itself is: landscape.
	const documentAspect = documentGuideAspect(state.selectedIdType);
	// On a tall camera view a long document is framed upright, turned a quarter
	// clockwise, so it fills the screen's height (lib/document-turn.ts). A laptop
	// webcam's landscape box keeps the landscape frame. The photo is turned back
	// before it is stored, so everything after the camera sees a landscape slip.
	// A desktop's camera fills the window, which is taller than wide, but the
	// webcam's frame is landscape: a document there is never turned.
	const viewAspect = useViewAspect(viewportRef, viewfinderVisible && !desktopCamera);
	const turned = viewAspect !== null && turnsDocument(documentAspect, viewAspect);
	// A picked photo's crop box takes the guide's shape on this device: a NIN
	// slip stands upright on a phone, and its crop is turned back to landscape
	// before it is stored, as the camera's is. Decided once per photo, so a turn
	// of the phone mid-crop does not reshape a box already placed.
	const cropGuide = useMemo(
		() =>
			documentCropGuide(documentAspect, {
				desktop: desktopCamera,
				screenAspect: typeof window === "undefined" ? 1 : window.innerWidth / window.innerHeight,
			}),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[documentAspect, cropperSrc],
	);
	// The guide on screen, and the shape the detector and the gate look for.
	const guideAspect =
		viewAspect !== null ? onScreenGuideAspect(documentAspect, viewAspect) : documentAspect;
	// The free band the full-screen overlay fitted an upright guide to, so the
	// guide crop takes the rectangle that was drawn (documentGuideRect).
	const guideBandRef = useRef<GuideBand | null>(null);
	const detectionCanvasRef = useRef<HTMLCanvasElement | null>(null);
	// The corner gate judges corners against what the applicant can SEE: the
	// preview is object-cover, so part of the frame is off screen.
	// A laptop webcam also sees the person: a "document" that is mostly their
	// face is refused (lib/face-in-document.ts). A rear camera skips this.
	const faceRef = useFaceWatch({
		videoRef: camera.videoRef,
		active: cameraActive && camera.isReady && isFrontFacingStream(camera.stream),
	});
	// "Leave verification?" is up over the camera: the card stays found and
	// judged, and no photo is taken until it is answered.
	const leaveQuestionOpen = useContext(LeaveQuestionOpenContext);
	// An infrared or black and white feed takes no document photo
	// (hooks/useCameraColour): not while it is refused, nor in the moment the
	// check takes to decide after a grey frame.
	const { gate: cameraColour } = useCameraColour(camera.videoRef, cameraActive && camera.isReady, camera.stream);
	const colourHeld = cameraColour !== "ok";
	const noColour = cameraColour === "no_colour";
	const colourHeldRef = useRef(colourHeld);
	colourHeldRef.current = colourHeld;
	const detection = useDocumentDetection({
		videoRef: camera.videoRef,
		canvasRef: detectionCanvasRef,
		// Not while the shutter's zoom plays: the camera keeps running under it
		// now, and a second photo must not be taken of the side just taken.
		enabled: cameraActive && camera.isReady && !captureZoom && !captured,
		// The photo waits for its recording; the card stays found and judged.
		holdCapture: !recordedEnough || leaveQuestionOpen || colourHeld,
		faceRef,
		uprightDocument: turned,
		documentAspect,
		getVisibleRegion: (frame) => {
			const viewport = viewportRef.current;
			return coverVisibleRegion(
				frame,
				viewport ? { width: viewport.clientWidth, height: viewport.clientHeight } : null,
			);
		},
	});
	const { compressDocument, isCompressing } = useImageCompress();
	const { level: lightLevel } = useLightLevel(
		camera.videoRef,
		cameraActive && camera.isReady,
	);
	const isBright = lightLevel === "bright";

	// ── Immersive capture ───────────────────────────────────────────────────
	//
	// The live camera takes the whole surface, matching the React Native and
	// Flutter screens: the framing guide has to be big enough to align a card
	// against, and the modal's banner, header, padding and footer eat roughly
	// a third of the viewport. On a phone that is the screen; on a desktop it
	// is the modal window, made taller for it (user, 2026-12-11: "make it look
	// like the mobile"), with the desktop layout of the same overlay
	// (ImmersiveOverlay `desktop`). It used to keep an inline 16:10 box under
	// the header there.
	//
	// Gated on the preview actually being live, so the chrome stays put through
	// the primer and the permission prompt — going immersive
	// before there is anything to see reads as the UI vanishing.
	const torch = useTorch(camera.stream);
	const setImmersiveCapture = useSetImmersiveCapture();
	// Deliberately NOT gated on `camera.isReady`: the stream takes a moment to
	// come up after the primer closes, and waiting for it rendered the inline
	// layout — header, letterboxed box, hint — for that beat before
	// swapping to full screen. The flash read as two different screens. Going
	// immersive the instant the primers are done means the spinner appears in
	// the surface the camera is about to fill.
	//
	// An error DOES drop back: the error panel carries Try Again / Upload and
	// needs the step's header for context and a way out.
	//
	// A picked photo's crop screen on a desktop is an ordinary modal screen
	// with its header, so the camera gives the surface back while it shows.
	const immersive =
		cameraSurface &&
		!camera.error &&
		!showReadyPrimer &&
		!needsPrimer &&
		!(desktopCamera && cropperSrc);
	const flowClose = useImmersiveClose();

	// A picked photo's crop screen takes the surface on a phone too, as the
	// React Native cropper does: it opens from the full-screen camera and is
	// its own full-screen editor (components/ImageCropper.tsx, `immersive`).
	const cropFullScreen = !!cropperSrc && !desktopCamera;

	useEffect(() => {
		setImmersiveCapture(immersive || cropFullScreen);
		// Release on unmount too: leaving mid-capture (back, an error boundary,
		// a completed capture) must not strand the modal without its chrome.
		return () => setImmersiveCapture(false);
	}, [immersive, cropFullScreen, setImmersiveCapture]);

	const specimenCountry = state.selectedCountry ?? config.country ?? null;
	const specimen: DocumentSpecimenSubject = {
		idType: state.selectedIdType,
		title: specimenTitle(state.selectedIdType, idTypeLabel, t),
		country: specimenCountry ? regionCountryName(specimenCountry, language) : null,
		countryCode: specimenCountry,
		// The back from the moment the card is turned over.
		side: phase === "back" || turningOver ? "back" : "front",
	};

	// Auto-capture framing gate — the Flutter logic, fed from this SDK's edge
	// detector. It decides the five visual states and the instruction; the
	// overlay only draws them. Rebuilt per side so the dwell and the fired
	// latch reset when the user flips the card.
	const gateRef = useRef<DocumentFramingGate | null>(null);
	if (!gateRef.current) {
		gateRef.current = new DocumentFramingGate({ expectedAspect: guideAspect });
	}
	useEffect(() => {
		gateRef.current = new DocumentFramingGate({ expectedAspect: guideAspect });
		setGuidance({ framing: "none", hint: "searching" });
		setDwell(0);
	}, [guideAspect, phase]);

	const [guidance, setGuidance] = useState<DocumentGuidance>({
		framing: "none",
		hint: "searching",
	});
	const [dwell, setDwell] = useState(0);

	// Feed the gate from the detector. `cardBounds` is in VIDEO pixels, so it is
	// normalised against the video frame it was measured in (it used to be
	// divided by the small detection canvas, which read every card as filling
	// the frame many times over and always asked the applicant to move back).
	useEffect(() => {
		const gate = gateRef.current;
		if (!gate || !cameraActive || !camera.isReady) return;
		// On a desktop the box is judged against the part of the webcam's frame
		// on screen (documentBoxInView): the window shows half its width.
		const viewport = viewportRef.current;
		const box =
			detection.cardBounds && detection.frameSize
				? desktopCamera && viewport
					? documentBoxInView(
							detection.cardBounds,
							detection.frameSize,
							coverVisibleRegion(detection.frameSize, {
								width: viewport.clientWidth,
								height: viewport.clientHeight,
							}),
						)
					: documentBoxFrom(detection.cardBounds, detection.frameSize)
				: null;
		// useLightLevel reports a band, not a luma; map it onto the gate's scale
		// so a dark frame still produces the "move somewhere brighter" hint.
		const brightness = lightLevel === "dark" ? 0.1 : 0.5;
		const framing = gate.update(box, { brightness });
		const { cornerProblem, detectorAvailable } = detection;
		// While a corner is off screen or crowded, no photo can be taken, so the
		// gate's steadiness count must not carry over to when it is fixed.
		if (detectorAvailable && cornerProblem && cornerProblem !== "no_document" && !gate.hasFired) {
			gate.reset();
		}
		setGuidance(withCornerGuidance(framing, cornerProblem, detectorAvailable));
		setDwell(gate.progress(Date.now()));
	}, [
		detection.cardBounds,
		detection.frameSize,
		detection.isCardDetected,
		detection.isStable,
		detection.cornerProblem,
		detection.detectorAvailable,
		cameraActive,
		camera.isReady,
		lightLevel,
	]);

	// The shutter takes a photo only when the corner gate passes (all four
	// corners in view, with room past them). When the detector cannot run on
	// this device the shutter keeps its old guide crop so nobody is stranded.
	const cornersBlock = detection.detectorAvailable && detection.cornerProblem !== null;
	const shutterBlocked = cornersBlock || colourHeld;
	const noColourText = t("general.camera.noColour");
	const shutterBlockedReason = noColour
		? noColourText
		: cornersBlock
		? documentHintText(CORNER_HINTS[detection.cornerProblem ?? "no_document"], documentName, t)
		: null;
	const shownHint = noColour ? noColourText : documentHintText(guidance.hint, documentName, t);

	// Report a denied camera permission to onError once. Document capture still
	// offers a gallery-upload fallback, so this is informational — the flow isn't
	// hard-blocked here (unlike liveness).
	const permissionReportedRef = useRef(false);
	useEffect(() => {
		if (camera.permissionDenied && !permissionReportedRef.current) {
			permissionReportedRef.current = true;
			safeReportError(
				config.onError,
				new VerificationError(
					"camera_permission_denied",
					"Camera access is required to photograph your document. Please allow camera access to continue.",
				),
			);
		}
		if (!camera.permissionDenied) permissionReportedRef.current = false;
	}, [camera.permissionDenied, config]);

	// Mirror the PREVIEW on a front-facing camera, exactly as the selfie steps
	// do: an unmirrored front camera moves the opposite way to the user, which
	// makes lining a card up against the guide needlessly fiddly.
	//
	// The stored photo stays UNMIRRORED, which is where this differs from the
	// selfie steps (they mirror both). A document is read, not looked at: the
	// server's OCR, MRZ scanner and barcode decoders all need the true image,
	// and a flipped one would fail them silently. Both guides are horizontally
	// centred, so the crop takes the same region either way — only the content
	// inside it is flipped back.
	//
	// Front-facing is decided by `isFrontFacingStream`, which mirrors only on
	// positive evidence. The rule this replaced (`facingMode !== 'environment'`)
	// treated an absent `facingMode` as front and so mirrored rear cameras on
	// every browser that omits it.
	const [mirrorPreview, setMirrorPreview] = useState(false);
	useEffect(() => {
		setMirrorPreview(isFrontFacingStream(camera.stream));
	}, [camera.stream]);

	// Silent capture (lib/silent-capture.ts), which runs on this step only:
	// when the document camera is a FRONT one (a laptop webcam), it is also
	// looking at the person, so one unposed frame is taken shortly after each
	// side's camera goes live. A phone's rear camera sees only the document and
	// takes nothing.
	useSilentCapture({
		videoRef: camera.videoRef,
		active: cameraActive && camera.isReady && mirrorPreview,
		delayMs: DOCUMENT_FRAME_DELAY_MS,
	});

	// ---------------------------------------------------------------------------
	// Video recording — starts when camera stream is available
	// ---------------------------------------------------------------------------

	// Whether this run takes several IDs, read when a recording stops.
	const multiIdRef = useRef(false);
	multiIdRef.current = multiIdPlan(config, state, config.serverConfig.idTypes) !== null;
	// Which capture of each side is current (lib/document-recordings.ts): an
	// upload that lands after that side was captured again is dropped. Per side,
	// so starting the back's recording never drops the front's upload in flight.
	const recordingTokenRef = useRef(emptyRecordingCaptures());

	// The side being recorded. The stream runs on from the front to the back,
	// so a new side, not a new stream, is what starts the next recording, and
	// the back's starts with the turn-over that leads to it: by the time the
	// back is photographed its recording is long enough to be checked.
	const recordingSide = recordingSideOf({ cameraActive, phase, turningOver });

	useEffect(() => {
		if (!camera.stream || !recordingSide) return;

		const created = createVideoRecorder(camera.stream, DOCUMENT_VIDEO_BITRATE, microphoneRef.current);
		if (!created) return; // MediaRecorder not supported in this browser
		const { recorder, mimeType } = created;
		// This recording's own chunks. Shared between recordings, the last chunk
		// of a discarded one could land in the next one's file.
		let chunks: Blob[] = [];

		// Capture which side this recording is for.
		const sideAtStart: "front" | "back" = recordingSide;
		recordingSideRef.current = sideAtStart;
		// A new capture of this side: whatever recording it had before (an
		// earlier take, or one restored with a resumed session) is not this one's.
		const token = renewCapture(recordingTokenRef.current, sideAtStart);
		dispatch({ type: "CLEAR_DOCUMENT_VIDEO", payload: sideAtStart });

		recorder.ondataavailable = (e) => {
			if (e.data.size > 0) chunks.push(e.data);
		};
		recorder.onstop = () => {
			if (!isCurrentCapture(recordingTokenRef.current, sideAtStart, token)) return;
			if (chunks.length > 0) {
				const blob = new Blob(chunks, {
					type: mimeType,
				});
				chunks = [];
				logCaptureSize(`document ${sideAtStart} video`, blob);
				dispatch({
					type:
						sideAtStart === "back" ?
							"SET_DOCUMENT_BACK_VIDEO"
						:	"SET_DOCUMENT_FRONT_VIDEO",
					payload: blob,
				});
				// Uploaded now, as the photos are, so the recording is on the
				// session's saved progress: a session resumed later (a reload, a
				// return the next day) has no blob in memory, and the recording
				// was lost. Best effort; the submit uploads the blob if this
				// fails. A multi-ID run's recordings are per ID and go at submit.
				if (!multiIdRef.current) {
					const type = sideAtStart === "back" ? "document_back_video" : "document_front_video";
					void journeyUpload(type, () => withRetry(() => config.api.upload(blob, type))).then(
						(mediaId) => {
							if (!isCurrentCapture(recordingTokenRef.current, sideAtStart, token)) return;
							dispatch({
								type: "SET_MEDIA_ID",
								payload: { mediaType: sideAtStart === "back" ? "documentBackVideo" : "documentFrontVideo", mediaId },
							});
						},
						() => undefined,
					);
				}
			}
		};
		recorder.start(200);
		recorderRef.current = recorder;
		// No photo of this side until its recording has run long enough.
		recordingStartedAtRef.current = performance.now();
		setRecordedEnough(false);
		const enough = window.setTimeout(() => setRecordedEnough(true), MIN_RECORDED_MS);

		return () => {
			window.clearTimeout(enough);
			recordingStartedAtRef.current = null;
			setRecordedEnough(true);
			// If the recorder was already stopped manually (e.g. on capture), let
			// the original onstop dispatch the recorded blob — don't disturb it.
			if (recorder.state === "inactive") {
				if (recorderRef.current === recorder) recorderRef.current = null;
				return;
			}
			// Otherwise the user navigated away mid-recording — discard.
			chunks = [];
			recorder.ondataavailable = null;
			recorder.onstop = null;
			try {
				recorder.stop();
			} catch {
				/* already stopped */
			}
			if (recorderRef.current === recorder) recorderRef.current = null;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [camera.stream, recordingSide, dispatch]);

	// Stop the active recorder. When `save` is true, the existing onstop handler
	// dispatches the blob to the right slot. When false (user-initiated discard),
	// chunks are cleared first and onstop is suppressed.
	const stopDocRecorder = useCallback((save: boolean) => {
		const r = recorderRef.current;
		if (!r) return;
		if (!save) {
			r.ondataavailable = null;
			r.onstop = null;
		}
		if (r.state !== "inactive") {
			try {
				r.stop();
			} catch {
				/* already stopped */
			}
		}
		recorderRef.current = null;
		recordingStartedAtRef.current = null;
	}, []);

	// ---------------------------------------------------------------------------
	// Auto-capture from document detection
	// ---------------------------------------------------------------------------

	useEffect(() => {
		if (!detection.capturedImage || !cameraActive) return;
		// Discourage auto-capture while lighting is poor — a too-dark or glare-blown
		// frame won't OCR. The manual shutter still works (user override); the
		// detector will re-fire once the card stabilizes under acceptable light.
		if (lightLevel !== "ok" || colourHeld) {
			detection.reset();
			return;
		}
		const captured = detection.capturedImage;
		// The region the photo actually kept (corners plus bleed), so the zoom
		// lands on exactly what was stored.
		const bounds = detection.captureBounds;
		// Snapshot the live frame, so we can animate the crop-in (camera zooming
		// onto the document) rather than hard-cutting to the tight cropped still.
		// Falls back to an instant swap when we can't animate.
		//
		// The camera is not stopped here. Leaving the side stops it (the review,
		// or a front to look at first), and a back that follows straight away
		// keeps it running through the turn-over (`turningOver`).
		const video = camera.videoRef.current;
		const snap =
			video && bounds && video.videoWidth > 0 ? grabFrameSnapshot(video) : null;
		detection.reset();
		stopDocRecorder(true);
		afterCapturedTick(() => {
			if (snap && bounds && !prefersReducedMotion()) {
				setCaptureZoom({
					snapshot: snap.url,
					videoW: snap.w,
					videoH: snap.h,
					bounds,
					mirror: mirrorPreview,
					captured,
				});
			} else {
				storeCapture(captured, "camera");
			}
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [detection.capturedImage, lightLevel, colourHeld]);

	// Left during the tick (Back, the flow closing): the photo is not handed on.
	useEffect(
		() => () => {
			if (capturedTimerRef.current !== null) window.clearTimeout(capturedTimerRef.current);
			capturedTimerRef.current = null;
			setCaptured(null);
		},
		[phase],
	);

	/** Shows the side's tick in the frame, then moves on with `then`. */
	function afterCapturedTick(then: () => void) {
		setCaptured(phase === "back" ? "back" : "front");
		capturedTimerRef.current = window.setTimeout(() => {
			capturedTimerRef.current = null;
			setCaptured(null);
			then();
		}, CAPTURED_TICK_MS);
	}

	// Finish the zoom-crop animation: drop the overlay and commit the still.
	const finishCaptureZoom = useCallback(() => {
		if (!captureZoom) return;
		const captured = captureZoom.captured;
		setCaptureZoom(null);
		storeCapture(captured, "camera");
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [captureZoom, phase, isTwoSided]);

	// ---------------------------------------------------------------------------
	// Store a captured image for the current phase
	// ---------------------------------------------------------------------------

	function storeCapture(base64: string, source: "camera" | "upload", original: FileMetadataValues | null = null) {
		if (phase !== "front" && phase !== "back") return;
		sourcesRef.current[phase] = source;
		// Kept with the photo, so its upload says camera or file however it
		// comes back to this step (lib/document-capture-source.ts), with the
		// original's own details: a picked file's, read before it was cropped
		// and compressed, or the camera's at this moment (lib/file-metadata).
		rememberCaptureSource(base64, source, source === "camera" ? liveCaptureMetadata("document") : original);
		// A photo from the device has no recording: drop any the side still had,
		// and any upload of one still in flight.
		if (source === "upload") {
			renewCapture(recordingTokenRef.current, phase);
			dispatch({ type: "CLEAR_DOCUMENT_VIDEO", payload: phase });
		}
		if (phase === "front") {
			setFrontPreview(base64);
			dispatch({ type: "SET_DOCUMENT_FRONT", payload: base64 });
		} else {
			setBackPreview(base64);
			dispatch({ type: "SET_DOCUMENT_BACK", payload: base64 });
		}
		const next = afterDocumentCapture(config, {
			side: phase,
			twoSided: isTwoSided,
			...sourcesRef.current,
			hasBack: phase === "back" || !!backPreview,
		});
		if (next === "preview-front" || next === "scan-back") {
			setPhase("front-preview");
			// Nothing was tapped, so they are still holding up the front.
			if (next === "scan-back") proceedToBack(FLIP_UNTAPPED_MS);
			return;
		}
		setPhase("review");
		setHandingOver(next === "hand-over");
	}

	// A Sandbox sample stands in for this side, or, picked for an ID card's
	// front, for both sides at once. It is shown and continued with like a
	// photo, and named by its id at upload (lib/sample-documents.ts).
	function takeSamples(picked: PickedSample[]) {
		if (phase !== "front" && phase !== "back") return;
		stopDocRecorder(false);
		setUploadError(null);
		const [first, back] = picked;
		if (!first) return;
		if (phase === "back" || !back || !isTwoSided) {
			storeCapture(first.image, "upload");
			return;
		}
		sourcesRef.current = { front: "upload", back: "upload" };
		for (const side of ["front", "back"] as const) {
			renewCapture(recordingTokenRef.current, side);
			dispatch({ type: "CLEAR_DOCUMENT_VIDEO", payload: side });
		}
		setFrontPreview(first.image);
		dispatch({ type: "SET_DOCUMENT_FRONT", payload: first.image });
		setBackPreview(back.image);
		dispatch({ type: "SET_DOCUMENT_BACK", payload: back.image });
		setPhase("review");
	}

	// The sample offer for the side on screen (Sandbox only; renders nothing elsewhere).
	// Never at the end of the scrolling body: pinned above "Protected by"
	// (step-footer-slot.tsx), so a tester sees it without scrolling (user,
	// 2026-12-12). Only the sample: the screen's own buttons stay in its content.
	const sampleOffer = () =>
		phase === "front" || phase === "back" ? (
			<SampleDocumentAction
				input={{ type: phase === "back" ? "document_back" : "document_front", passport: isPassportIdType(state.selectedIdType) }}
				withBack={phase === "front" && isTwoSided}
				onPick={takeSamples}
				disabled={isBusy}
				className='pt-2'
			/>
		) : null;
	const pinnedSampleOffer = () => <StepFooter>{sampleOffer()}</StepFooter>;

	function finishFlip() {
		if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
		flipTimerRef.current = null;
		setShowFlipBanner(false);
		setPhase("back");
		detection.reset();
	}

	function proceedToBack(hold = FLIP_TAPPED_MS) {
		if (backPreview) {
			setPhase("review");
			return;
		}
		// Upload-only has no card to flip in front of a camera: the back's own
		// upload screen says what to add next.
		if (uploadOnly) {
			setPhase("back");
			return;
		}
		setShowFlipBanner(true);
		flipTimerRef.current = setTimeout(finishFlip, hold);
	}

	// ---------------------------------------------------------------------------
	// File upload / drop
	// ---------------------------------------------------------------------------

	/** The picked file's own details, being read while the person crops it (lib/file-metadata). */
	const pickedDetailsRef = useRef<Promise<FileMetadataValues | null> | null>(null);

	const handleFileChange = useCallback(
		(e: React.ChangeEvent<HTMLInputElement>) => {
			const file = e.target.files?.[0];
			if (!file) return;
			uploadPendingRef.current = false; // a file was chosen — not a cancel
			// Its own details, read now: cropping and compressing strip them.
			pickedDetailsRef.current = readFileMetadata(file);
			const reader = new FileReader();
			reader.onload = () => {
				setUploadError(null);
				setPauseForCrop(true);
				setCropperSrc(reader.result as string);
			};
			reader.readAsDataURL(file);
			e.target.value = "";
		},
		[],
	);

	const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
		e.preventDefault();
		const file = e.dataTransfer.files?.[0];
		if (!file || !file.type.startsWith("image/")) return;
		pickedDetailsRef.current = readFileMetadata(file);
		const reader = new FileReader();
		reader.onload = () => {
			setUploadError(null);
			setPauseForCrop(true);
			setCropperSrc(reader.result as string);
		};
		reader.readAsDataURL(file);
	}, []);

	const handleCropConfirm = useCallback(
		async (cropped: string) => {
			// Uploaded/cropped documents go through OCR too — keep them sharp.
			const compressed = await compressDocument(cropped);
			logCaptureSize("document still (cropped upload)", compressed);
			setPauseForCrop(false);
			setPickerFrame(null);
			setCropperSrc(null);
			const original = (await pickedDetailsRef.current) ?? null;
			pickedDetailsRef.current = null;
			storeCapture(compressed, "upload", original);
		},
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[compressDocument, phase, isTwoSided],
	);

	// Restore the camera after an upload that didn't produce a cropper (e.g. the
	// user cancelled the OS file picker), so the step never gets stuck on an
	// empty/collapsed screen.
	const cancelUpload = useCallback(() => {
		uploadPendingRef.current = false;
		setPickerFrame(null);
		setPauseForCrop(false); // cameraActive flips back on → useCamera restarts
	}, []);

	// A picker closed with no file says so (the input's `cancel` event, Safari
	// 16.4+, Chrome 113+, Firefox 91+): the camera comes straight back. The
	// focus check in openUpload covers older browsers.
	useEffect(() => {
		const input = fileInputRef.current;
		if (!input) return;
		const onCancel = () => {
			if (uploadPendingRef.current) cancelUpload();
		};
		input.addEventListener("cancel", onCancel);
		return () => input.removeEventListener("cancel", onCancel);
	}, [cancelUpload]);

	const openUpload = useCallback(() => {
		stopDocRecorder(false);
		const video = camera.videoRef.current;
		setPickerFrame(video && video.videoWidth > 0 ? grabFrameSnapshot(video)?.url ?? null : null);
		camera.stop();
		setPauseForCrop(true);
		uploadPendingRef.current = true;

		// The native file dialog gives no "cancelled" event. When the window
		// regains focus after it closes, check (after a tick, so a real selection's
		// change event lands first) whether a file was chosen — if not, recover.
		const onFocus = () => {
			window.removeEventListener("focus", onFocus);
			window.setTimeout(() => {
				if (uploadPendingRef.current) cancelUpload();
			}, 500);
		};
		window.addEventListener("focus", onFocus);

		fileInputRef.current?.click();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [camera, stopDocRecorder, cancelUpload]);

	// Upload-only: open the picker straight from the side's upload screen. There
	// is no camera to pause or recording to discard, and a cancelled picker just
	// leaves that screen as it was.
	const chooseFile = useCallback(() => {
		fileInputRef.current?.click();
	}, []);

	// ---------------------------------------------------------------------------
	// Manual capture button
	// ---------------------------------------------------------------------------

	const handleManualCapture = useCallback(async () => {
		// The shutter waits for the recording as the automatic photo does, and
		// takes the frame at the end of the wait, so the photo is still the
		// recording's last moment.
		const startedAt = recordingStartedAtRef.current;
		const short = recordingShortBy(startedAt, performance.now());
		if (short > 0) {
			setHoldingShutter(true);
			await new Promise((resolve) => window.setTimeout(resolve, short));
			setHoldingShutter(false);
			// The side was taken or left while waiting: nothing to photograph.
			if (recordingStartedAtRef.current !== startedAt) return;
		}
		// No photo from a feed without colour; the shutter says why.
		if (colourHeldRef.current) return;
		const video = camera.videoRef.current;
		if (!video || video.readyState < video.HAVE_CURRENT_DATA) return;
		const frame = { width: video.videoWidth, height: video.videoHeight };

		// With the detector running, the shutter keeps the same region the
		// auto-capture would: the detected corners plus the bleed past them, so
		// the photo never cuts a corner (or a passport's MRZ). It does nothing
		// until the corners pass; the button says why.
		let crop: ReturnType<typeof documentCropRect> = null;
		if (detection.detectorAvailable) {
			const quad = detection.getPassingQuad();
			if (!quad) return;
			crop = bleedCropRect(quad, frame);
		} else {
			// The detector cannot run here: store the region under the guide,
			// not the whole frame. The preview is `object-cover`, so the user only
			// saw a slice of the sensor frame; keeping all of it hands back a
			// wider, zoomed-out photo than the one they framed.
			// The band is the one the overlay drew the guide in, which it reports
			// (a phone's or the desktop window's, lib/immersive-layout.ts).
			const viewport = viewportRef.current;
			const view = viewport
				? { width: viewport.clientWidth, height: viewport.clientHeight }
				: null;
			crop = view
				? documentCropRect({
						frame,
						view,
						aspect: guideAspect,
						band: guideBandRef.current,
					})
				: null;
		}
		// An upright slip is turned back to landscape before it is stored.
		const raw = cropVideoFrame(video, crop, { turnBack: turned });
		if (!raw) return;

		const compressed = await compressDocument(raw);
		logCaptureSize("document still (manual)", compressed);
		stopDocRecorder(true);
		// Not stopped: see the auto-capture above.
		detection.reset();
		setUploadError(null);
		afterCapturedTick(() => storeCapture(compressed, "camera"));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [
		camera,
		compressDocument,
		detection,
		phase,
		isTwoSided,
		stopDocRecorder,
		immersive,
		guideAspect,
		turned,
	]);

	// ---------------------------------------------------------------------------
	// Upload images and advance to liveness
	// ---------------------------------------------------------------------------

	// Move on from stored uploads: a successful Continue, or "Continue anyway"
	// past the capture check, which uploads and checks nothing again.
	const advance = useCallback(() => {
		clearCaptureCheck();
		// Skip liveness when the org has it disabled for this ID: go straight
		// on to the steps after the capture. Back reads the same rule.
		const skipLiveness = !livenessRunsFor(config, captureLegIdType(state));
		const afterRun = skipLiveness ? stepAfterCapture(config, verifiedIdsFromState(state, config)) : "liveness";
		// Multi-ID: this slot is done — commit its evidence and move to the
		// next slot's picker, or on to liveness after the last slot.
		const plan = multiIdPlan(config, state, config.serverConfig.idTypes);
		if (!skipLiveness && (!plan || plan.last)) primeSpeech();
		if (plan) {
			dispatch({
				type: "COMMIT_MULTI_ID_SLOT",
				payload: { nextStep: plan.last ? afterRun : "id-type" },
			});
			return;
		}
		dispatch({ type: "SET_STEP", payload: afterRun });
	}, [clearCaptureCheck, config, dispatch, state]);

	const handleContinue = useCallback(async () => {
		if (!frontPreview) return;

		setIsUploading(true);
		setUploadError(null);
		setRetryInfo(null);

		const api = config.api;
		const onRetry = (attempt: number, total: number) =>
			setRetryInfo({ attempt, total });
		// A one-sided document has no back: a back left from a two-sided ID
		// picked earlier in the flow must not be submitted with it.
		if (!isTwoSided && (state.documentBackImage || state.mediaIds.documentBack || state.mediaIds.documentBackVideo)) {
			dispatch({ type: "CLEAR_DOCUMENT_BACK" });
		}

		try {
			// Convert base64 to blob for upload
			const toBlob = (dataUrl: string): Blob => {
				const [header, data] = dataUrl.split(",");
				const mime = header.match(/:(.*?);/)?.[1] ?? "image/jpeg";
				const binary = atob(data);
				const bytes = new Uint8Array(binary.length);
				for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
				return new Blob([bytes], { type: mime });
			};

			// Upload front (retried on transient failures: network / timeout / 5xx)
			const frontBlob = toBlob(frontPreview);
			const frontMediaId = await journeyUpload("document_front", () =>
				withRetry(() => api.upload(frontBlob, "document_front", captureUploadOptions(frontPreview)), { onRetry }),
			);
			dispatch({
				type: "SET_MEDIA_ID",
				payload: { mediaType: "documentFront", mediaId: frontMediaId },
			});

			// Upload back if present
			const uploads: Array<{ side: CaptureSide; mediaId: string }> = [
				{ side: "front", mediaId: frontMediaId },
			];
			if (isTwoSided && backPreview) {
				const backBlob = toBlob(backPreview);
				const backMediaId = await journeyUpload("document_back", () =>
					withRetry(() => api.upload(backBlob, "document_back", captureUploadOptions(backPreview)), { onRetry }),
				);
				dispatch({
					type: "SET_MEDIA_ID",
					payload: { mediaType: "documentBack", mediaId: backMediaId },
				});
				uploads.push({ side: "back", mediaId: backMediaId });
			}

			setRetryInfo(null);
			// Ask whether the verification can read these photos before moving on,
			// so a photo it could not read is retaken now rather than declined
			// later. The uploads stay stored: "Continue anyway" does not redo them.
			const problems = await checkCapture(uploads);
			setIsUploading(false);
			if (problems.length > 0) {
				// The first problem is the one asked to be fixed (drop-off insights).
				recordJourneyEvent("capture_rejected", captureRejectedDetail(problems[0].kind));
				setCaptureProblems(problems);
				return;
			}
			// "Checking your {document}" turns into a tick before the step moves
			// on (hooks/useCheckPassedHold.ts); the review's Continue goes at once.
			if (handingOver) checkPassed.pass(advance);
			else advance();
		} catch (err) {
			// Retries exhausted — show the inline error AND report a typed error once.
			setRetryInfo(null);
			setIsUploading(false);
			const verificationError = mapToVerificationError(err, "upload", t);
			setUploadError(verificationError.message);
			safeReportError(config.onError, verificationError);
			// The sheet for a send that failed; a refusal of the session itself
			// (cancelled, declined, credits, the key) is not an upload problem.
			if (UPLOAD_SHEET_CODES.has(verificationError.code)) {
				uploadErrorSheet.show(err, { retry: () => void continueRef.current() });
			}
		}
	}, [
		frontPreview,
		backPreview,
		isTwoSided,
		state.documentBackImage,
		state.mediaIds.documentBack,
		state.mediaIds.documentBackVideo,
		config,
		dispatch,
		checkCapture,
		setCaptureProblems,
		advance,
		handingOver,
		checkPassed.pass,
		t,
		uploadErrorSheet.show,
	]);
	continueRef.current = handleContinue;

	// The scan that just landed uploads with no Continue to press. Once per
	// capture: the review's own buttons take over if this one needs them.
	useEffect(() => {
		if (!handingOver || phase !== "review" || handoverStartedRef.current) return;
		handoverStartedRef.current = true;
		void handleContinue();
	}, [handingOver, phase, handleContinue]);

	// ---------------------------------------------------------------------------
	// Retake helpers
	// ---------------------------------------------------------------------------

	const stopHandover = () => {
		setHandingOver(false);
		handoverStartedRef.current = false;
	};

	const retakeFront = () => {
		stopHandover();
		clearCaptureCheck();
		stopDocRecorder(false);
		// The old recording's upload may still be in flight: it is not the next photo's.
		renewCapture(recordingTokenRef.current, "front");
		setCaptureZoom(null);
		setFrontPreview(null);
		setUploadError(null);
		dispatch({ type: "CLEAR_DOCUMENT_FRONT" });
		detection.reset();
		setPhase("front");
		// Upload-only: Replace opens the picker in the same tap. Cancelling it
		// leaves the front's upload screen, where the user can choose again.
		if (uploadOnly) chooseFile();
	};

	const retakeBack = () => {
		stopHandover();
		clearCaptureCheck();
		stopDocRecorder(false);
		renewCapture(recordingTokenRef.current, "back");
		setCaptureZoom(null);
		setBackPreview(null);
		setUploadError(null);
		dispatch({ type: "CLEAR_DOCUMENT_BACK" });
		detection.reset();
		setPhase("back");
		if (uploadOnly) chooseFile();
	};

	const handleBack = () => {
		camera.stop();
		setCaptureZoom(null);
		detection.reset();
		// Flagged as Back, so an ID list of one steps on back past itself.
		dispatch({ type: "SET_STEP", payload: "id-type", back: true });
	};

	// A document from another country (the capture check's `country: false`):
	// back to where the country is chosen, when the flow offers more than one.
	// A business applicant's leg keeps its own country flow, so it is not offered there.
	const changeCountryStep: VerificationStep | null =
		!isBusinessFlow(config) && (config.countries?.length ?? 0) > 1
			? countryOnIdStep(config) ? "id-type" : "country-select"
			: null;

	// The country the document names, when the server says (2026-12-01), and
	// whether the flow can switch to it with the same ID and keep the photos:
	// the countries the picker offers, the ID types offered there, and never in
	// a multi-ID run, whose committed IDs belong to the picked country.
	const documentIssuer = captureProblems ? wrongCountryIssuer(captureProblems) : null;
	const countryOptions = changeCountryStep ? applicantCountryOptions(config) : [];
	const ownCountryList = config.countries?.find((c) => c.country === config.country)?.idTypes;
	const canSwitchCountry = canSwitchDocumentCountry({
		issuer: documentIssuer,
		idType: state.selectedIdType,
		countryOptions,
		countries: config.countries,
		// `config.idTypes` is the picked country's own list when it has one;
		// only otherwise is it the flow's list that other countries fall back to.
		rootIdTypes: ownCountryList?.length ? undefined : config.idTypes,
		serverIdTypes: config.serverConfig.idTypes,
		multiId: multiIdPlan(config, state, config.serverConfig.idTypes) !== null,
	});

	// The one-tap switch. The ID type, photos and uploads stay (the server reuses
	// its reading of them), so it moves on exactly as a clean Continue does, but
	// only once the config has taken the new country: what follows the capture
	// (liveness, the steps after it) is read for that country, not the old one.
	const [switchedTo, setSwitchedTo] = useState<AnyCountry | null>(null);
	const handleSwitchCountry = () => {
		if (!documentIssuer) return;
		// The applicant's choice, so it is on the journey; the ID stays as it is.
		recordCountryChoice(state.selectedCountry ?? config.country, documentIssuer);
		dispatch({ type: "SWITCH_DOCUMENT_COUNTRY", payload: documentIssuer as AnyCountry });
		// Only the country is settled: a cut-off photo, or a face or barcode the
		// check could not read, is still raised, as after a clean Continue, rather
		// than slipping through to be declined later.
		const rest = (captureProblems ?? []).filter((p) => p.kind !== "wrong_country");
		if (rest.length > 0) {
			setCaptureProblems(rest);
			return;
		}
		setSwitchedTo(documentIssuer as AnyCountry);
	};
	useEffect(() => {
		if (!switchedTo || config.country !== switchedTo) return;
		setSwitchedTo(null);
		advance();
	}, [switchedTo, config.country, advance]);

	const handleChangeCountry = () => {
		clearCaptureCheck();
		camera.stop();
		setCaptureZoom(null);
		detection.reset();
		if (canSwitchCountry && documentIssuer && state.selectedIdType) {
			// The photos are kept for now: picking the document's own country
			// brings them back to this review, any other pick drops them (the
			// reducer's SET_COUNTRY and SELECT_ID_TYPE).
			dispatch({
				type: "SET_COUNTRY_SWITCH_HINT",
				payload: { country: documentIssuer as AnyCountry, idType: state.selectedIdType },
			});
		} else {
			dispatch({ type: "CLEAR_DOCUMENT_FRONT" });
			dispatch({ type: "CLEAR_DOCUMENT_BACK" });
		}
		dispatch({ type: "SET_STEP", payload: changeCountryStep! });
	};

	// A document from the picked country instead: start again from its front.
	// The back held is the other document's, so it goes too.
	const handleScanAnother = () => {
		if (isTwoSided && backPreview) {
			renewCapture(recordingTokenRef.current, "back");
			setBackPreview(null);
			dispatch({ type: "CLEAR_DOCUMENT_BACK" });
		}
		retakeFront();
	};

	// ---------------------------------------------------------------------------
	// Labels
	// ---------------------------------------------------------------------------

	const isBusy = isCompressing || isUploading;

	// A problem brings the review back: that is where its Retake and Try Again
	// live.
	const showHandover =
		handingOver && phase === "review" && !uploadError && !captureProblems?.length;

	// The gallery is offered only where the workflow allows upload, the
	// camera-denied screen included. It used to be offered there whatever the
	// workflow said, as an escape hatch, so refusing the camera was a way round a
	// scan-only workflow: the generated-face attack of 2026-12-17 submitted its
	// passport as a picture file. A person who refused the camera can allow it
	// and Try Again, or carry on on a phone.
	const showUploadFallback = allowUpload;

	// Centered spinner overlay shown over the document preview frame while uploading.
	const uploadOverlay = (
		<div className='absolute inset-0 flex items-center justify-center bg-black/40 animate-fade-in'>
			<div className='relative flex items-center justify-center'>
				<div className='absolute h-16 w-16 rounded-full border-2 border-primary/40 animate-pulse-ring' />
				<div className='flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 backdrop-blur-sm'>
					<Loader2 className='h-6 w-6 animate-spin text-primary' />
				</div>
			</div>
		</div>
	);

	// Each case is its own catalogue entry, so a workflow can reword it whole.
	const doc = { document: documentName };
	// During the turn-over the header already says what comes next: the back.
	// "Tap Next" would name a button that is not there, and changing the header
	// when the turn-over ends would move the box under it.
	const headerPhase: ScanPhase = turningOver ? "back" : phase;
	const titleKey =
		headerPhase === "front" ?
			isTwoSided ?
				uploadOnly ? "uploadDocument.title.uploadFront" : "uploadDocument.title.scanFront"
			: uploadOnly ? "uploadDocument.title.upload"
			: "uploadDocument.title.capture"
		: headerPhase === "front-preview" ?
			uploadOnly ? "uploadDocument.title.frontAdded" : "uploadDocument.title.frontCaptured"
		: headerPhase === "back" ?
			uploadOnly ? "uploadDocument.title.uploadBack" : "uploadDocument.title.scanBack"
		: "uploadDocument.title.review";
	const title = t(titleKey, doc);

	// Upload-only copy: the same beats, with the camera's words taken out.
	const descriptionKey =
		headerPhase === "front" ?
			isTwoSided ?
				uploadOnly ? "uploadDocument.description.uploadFront" : "uploadDocument.description.scanFront"
			: uploadOnly ? "uploadDocument.description.upload"
			: "uploadDocument.description.capture"
		: headerPhase === "front-preview" ?
			uploadOnly ? "uploadDocument.description.frontAdded" : "uploadDocument.description.frontCaptured"
		: headerPhase === "back" ?
			uploadOnly ? "uploadDocument.description.uploadBack" : "uploadDocument.description.scanBack"
		: isTwoSided ?
			uploadOnly ? "uploadDocument.description.reviewBothAdded" : "uploadDocument.description.reviewBoth"
		: "uploadDocument.description.review";
	const description = t(descriptionKey, doc);

	// ---------------------------------------------------------------------------
	// Render
	// ---------------------------------------------------------------------------

	// A restored side on its way: the review's card, pulsing, where the photo will be.
	if (restoring)
		return (
			<div className='space-y-5 animate-slide-up'>
				<StepHeader
					title={t("uploadDocument.title.review", doc)}
					description={t(isTwoSided ? "uploadDocument.description.reviewBoth" : "uploadDocument.description.review", doc)}
					onBack={handleBack}
				/>
				<div
					data-document-restoring
					role='img'
					aria-busy='true'
					aria-label={documentName}
					className='w-full rounded-2xl bg-primary/10 animate-pulse motion-reduce:animate-none motion-reduce:opacity-70'
					style={{ aspectRatio: documentAspect }}
				/>
			</div>
		);

	if (showHandover)
		return (
			<>
				<DocumentHandover retryInfo={retryInfo} documentName={documentName} passed={checkPassed.passed} />
				{uploadErrorSheet.sheet}
			</>
		);

	if (cropperSrc) {
		const cancelCrop = () => {
			setCropperSrc(null);
			setPauseForCrop(false);
		};
		if (cropFullScreen) {
			return (
				<div className='flex min-h-0 flex-1 flex-col'>
					<ImageCropper
						layout='immersive'
						src={cropperSrc}
						aspect={cropGuide.aspect}
						turnBack={cropGuide.turned}
						documentLabel={
							state.selectedIdType ?
								shortDocumentLabel(state.selectedIdType, idTypeLabel, t)
							:	undefined
						}
						onConfirm={handleCropConfirm}
						onCancel={cancelCrop}
					/>
				</div>
			);
		}
		return (
			<div className='space-y-4 animate-slide-up'>
				<StepHeader
					title={t(
						phase === "back" ? "uploadDocument.crop.titleBack" : "uploadDocument.crop.title",
					)}
					description={t("uploadDocument.crop.description")}
					onBack={cancelCrop}
				/>
				<ImageCropper
					src={cropperSrc}
					aspect={cropGuide.aspect}
					turnBack={cropGuide.turned}
					onConfirm={handleCropConfirm}
					onCancel={cancelCrop}
				/>
			</div>
		);
	}

	return (
		<div
			className={cn(
				'animate-slide-up',
				// Immersive drops the stack spacing along with the header:
				// the camera is the only child, and `space-y-5` would push it down by
				// a gap with nothing above it.
				immersive ? 'flex min-h-0 flex-1 flex-col' : 'space-y-5',
				// Review opts into the modal's flex layout (like CountrySelectStep) so
				// its action bar can be pinned instead of scrolling out of sight.
				// space-y-5 is KEPT there: the header and the review are siblings,
				// and collapsing their spacing to pin a footer would trade one layout
				// bug for another.
				phase === 'review' && 'flex min-h-0 flex-1 flex-col',
			)}>
			{/* The header is the step's own chrome. It names the document and,
			    on a two-sided one, the side ("Scan Back of Your …"), so nothing
			    under it repeats either. In immersive capture the overlay carries
			    it instead — the document pill names the document and the round
			    control is the way back — so rendering it here would leave a band
			    above a camera that is meant to own the screen. */}
			{!immersive && (
				<StepHeader title={title} description={description} onBack={handleBack} />
			)}
			{uploadErrorSheet.sheet}

			{/* The document turning over, where there is no camera box to play it in.
			    On the camera path it plays inside the box (below). */}
			{showFlipBanner && !turningOver && (
				<TurnOverPrompt
					message={t("uploadDocument.flipBanner")}
					aspect={documentAspect}
					accent={config.appearance?.primaryColor ?? "#5645F5"}
					subject={specimen}
				/>
			)}

			{/* Hidden file input */}
			<input
				ref={fileInputRef}
				type='file'
				accept='image/*'
				className='hidden'
				onChange={handleFileChange}
			/>

			{/* ------------------------------------------------------------------ */}
			{/* Front preview                                                        */}
			{/* ------------------------------------------------------------------ */}
			{phase === "front-preview" && !turningOver && !(showFlipBanner && config.documentReview !== true) && (
				<div className='space-y-4'>
					{/* The review's card and viewer (DocumentReview.tsx). */}
					<DocumentFrontPreview src={frontPreview!} aspect={documentAspect} />
					<div className='flex gap-3'>
						<Button
							variant='outline'
							className='flex-1 gap-2'
							onClick={retakeFront}
							disabled={isBusy}>
							{uploadOnly ?
								<ImageUp className='h-4 w-4' />
							:	<RotateCcw className='h-4 w-4' />}
							{t(uploadOnly ? "uploadDocument.replace" : "common.retake")}
						</Button>
						<Button
							className='flex-1 gap-2'
							onClick={() => proceedToBack()}
							disabled={isBusy}>
							{t(
								backPreview ? "uploadDocument.frontPreview.continueToReview"
								: uploadOnly ? "uploadDocument.frontPreview.nextUploadBack"
								: "uploadDocument.frontPreview.nextScanBack",
							)}
						</Button>
					</div>
				</div>
			)}

			{/* ------------------------------------------------------------------ */}
			{/* Review screen                                                        */}
			{/* ------------------------------------------------------------------ */}
			{phase === "review" && (
				<DocumentReview
					front={frontPreview!}
					back={isTwoSided ? backPreview : null}
					aspect={documentAspect}
					uploadOverlay={isUploading ? uploadOverlay : null}
					isBusy={isBusy}
					onRetakeFront={retakeFront}
					onRetakeBack={retakeBack}
					source={uploadOnly ? "upload" : "camera"}
					problemSides={uploadError ? undefined : captureProblems?.map((p) => p.side)}>
					{retryInfo && isUploading && (
						<p className='mb-2 text-center text-xs text-amber-700 dark:text-amber-400'>
							{t("uploadDocument.review.retrying", {
								attempt: retryInfo.attempt,
								total: retryInfo.total,
							})}
						</p>
					)}

					{captureProblems && captureProblems.length > 0 && !uploadError ?
						<DocumentCaptureWarning
							problems={captureProblems}
							uploadOnly={uploadOnly}
							isBusy={isBusy}
							onRetake={(side) => (side === "front" ? retakeFront() : retakeBack())}
							onContinueAnyway={advance}
							pickedCountry={config.country ?? ""}
							idType={state.selectedIdType}
							issuerOffered={issuerIsOffered(documentIssuer, countryOptions)}
							onSwitchCountry={canSwitchCountry ? handleSwitchCountry : undefined}
							onScanAnother={handleScanAnother}
							onChangeCountry={changeCountryStep ? handleChangeCountry : undefined}
						/>
					: uploadError ?
						<div className='space-y-3'>
							<Alert variant='destructive'>
								<TriangleAlert className='h-4 w-4' />
								<AlertTitle>{t("uploadDocument.review.uploadFailed")}</AlertTitle>
								<AlertDescription>{uploadError}</AlertDescription>
							</Alert>
							<Button
								className='w-full gap-2'
								onClick={handleContinue}
								disabled={isBusy}>
								{t("uploadDocument.tryAgain")}
							</Button>
						</div>
					:	<Button
							className='w-full gap-2'
							onClick={handleContinue}
							disabled={isBusy}>
							{isUploading ?
								<Loader2 className='h-4 w-4 animate-spin' />
							:	<Check className='h-4 w-4' />}
							{t("common.continue")}
						</Button>
					}
				</DocumentReview>
			)}

			{/* ------------------------------------------------------------------ */}
			{/* Camera permission primer (before the OS prompt)                     */}
			{/* ------------------------------------------------------------------ */}
			{showReadyPrimer && !showFlipBanner && (
				<ReadyPrimer
					{...documentReady({
						name: documentName,
						subject: { idType: specimen.idType, title: specimen.title, country: specimen.country, countryCode: specimen.countryCode },
						twoSided: isTwoSided,
						accent: config.appearance?.primaryColor ?? "#5645F5",
					})}
					onReady={() => setReady(true)}
					// Desktop only: take these photos on a phone instead
					// (lib/phone-capture.ts). Under the button (user, 2026-12-11),
					// inside the sheet, so it is never cut off.
					belowAction={phase === "front" ? <PhoneCaptureOffer step='document-capture' /> : undefined}
				/>
			)}
			{/* Sandbox: a sample in place of the camera, before it ever opens. */}
			{showReadyPrimer && !showFlipBanner && pinnedSampleOffer()}

			{needsPrimer && !showFlipBanner && (
				<CameraPermissionPrimer
					bodyText={t("primer.camera.bodyDocument")}
					onGrant={() => setPrimed(true)}
				/>
			)}

			{/* Upload-only: each side is a photo picked from the device. The camera
			    never starts on this step, so this panel is the whole capture screen. */}
			{uploadOnly && (phase === "front" || phase === "back") && (
				<DocumentUploadPanel
					busy={isBusy}
					onChoose={chooseFile}
					onDrop={handleDrop}
				/>
			)}
			{uploadOnly && pinnedSampleOffer()}

			{/* Desktop only: take these photos on a phone instead (lib/phone-capture.ts). */}
			{phase === "front" && !showFlipBanner && !showReadyPrimer && (needsPrimer || uploadOnly) && (
				<PhoneCaptureOffer step='document-capture' className='mt-2' />
			)}

			{/* ------------------------------------------------------------------ */}
			{/* Camera / capture screen                                             */}
			{/* ------------------------------------------------------------------ */}
			{viewfinderVisible && (
				<div className={immersive ? "flex min-h-0 flex-1 flex-col" : "space-y-3"}>
					<div
						ref={viewportRef}
						className={cn(
							"relative bg-black",
							// Immersive: fill the surface the modal handed over. The
							// negative margins are deliberate — the step body's padding is
							// already gone in immersive mode, but the flex parent still
							// bounds us, and `flex-1` here is what makes the camera the
							// full remaining height rather than a 16:10 letterbox.
							immersive
								? "min-h-0 flex-1 overflow-hidden"
								: "overflow-hidden rounded-xl",
							// A floor on the height for the desktop window, which is as
							// tall as its content: everything over the camera is
							// positioned, so without one it would have no height. Taller
							// than the inline box was (user, 2026-12-11: "make the modal
							// a bit longer"); a phone's window fills the screen and never
							// reaches it.
							immersive && desktopCamera && "xl:min-h-[min(720px,86vh)]",
						)}
						// Held to the window's height as well as the column's width, so a
						// wide full-screen column never pushes the camera off a short
						// screen; the room left is the header, strip and hints.
						style={immersive ? undefined : { aspectRatio: "16/10", maxWidth: "calc((100dvh - 21rem) * 1.6)", marginInline: "auto" }}
						onDragOver={allowUpload ? (e) => e.preventDefault() : undefined}
						onDrop={allowUpload ? handleDrop : undefined}>
						<video
							ref={camera.videoRef}
							autoPlay
							playsInline
							muted
							className={cn(
								"h-full w-full object-cover",
								// The desktop window's height is only a floor (min-height),
								// which a percentage height cannot resolve against.
								immersive && desktopCamera && "absolute inset-0",
								mirrorPreview && "transform-[scaleX(-1)]",
							)}
						/>
						<canvas
							ref={detectionCanvasRef}
							className='absolute hidden'
							aria-hidden='true'
						/>

						{(camera.isReady || turningOver) && !camera.error && immersive && (
							<ImmersiveOverlay
								side={phase === "back" || turningOver ? "back" : "front"}
								twoSided={isTwoSided}
								captured={!!captured}
								documentLabel={shortDocumentLabel(state.selectedIdType, idTypeLabel, t)}
								specimen={specimen}
								// The side's sample in the frame, the back's included: the turn-over
								// shows the card turning, the frame shows where the back goes
								// (user, 2026-11-18; it was hidden after the turn-over).
								showSpecimen
								turning={turningOver}
								country={state.selectedCountry ?? config.country ?? null}
								guideAspect={guideAspect}
								framing={guidance.framing}
								progress={dwell}
								// The detector takes the photo once the card has been still
								// STABILITY_DURATION_MS: the line follows that clock, so it closes
								// as the shot is taken (user, 2026-12-11).
								steady={detection.detectorAvailable ? { since: detection.steadySince, ms: STABILITY_DURATION_MS } : undefined}
								hint={turningOver ? t("uploadDocument.flipBanner") : shownHint}
								hintTone={turningOver ? "neutral" : immersiveHintTone({
									hint: guidance.hint,
									framing: guidance.framing,
									hintIsAction: shutterBlocked || documentHintIsAction(guidance.hint),
									blocked: shutterBlocked,
								})}
								busy={isCompressing || holdingShutter || !!captured}
								torch={torch.torch}
								hasTorch={torch.hasTorch}
								onToggleTorch={torch.toggleTorch}
								onCapture={handleManualCapture}
								shutterBlockedReason={turningOver ? t("uploadDocument.flipBanner") : shutterBlockedReason}
								onBack={handleBack}
								onUpload={allowUpload && !turningOver ? openUpload : null}
								onGuideBand={(band) => {
									guideBandRef.current = band;
								}}
								// The canvas cannot read a CSS variable, so the resolved brand
								// colour is passed in. Falls back to the SDK default.
								primaryColor={config.appearance?.primaryColor ?? "#5645F5"}
								cameraChoice={cameraChoice}
								desktop={desktopCamera}
								onClose={flowClose}
								note={
									<DesktopCaptureNote
										hidden={turningOver}
										onSwitchCamera={noColour && camera.canSwitch ? camera.switchCamera : null}
										tooBright={isBright}
									/>
								}
							/>
						)}

						{/* Says which side was taken, as the tick shows it. */}
						<span className='sr-only' role='status' aria-live='polite'>
							{captured ? t(!isTwoSided ? "uploadDocument.captured.document" : captured === "back" ? "uploadDocument.captured.back" : "uploadDocument.captured.front") : ""}
						</span>

						{!camera.isReady && !camera.error && !turningOver && (
							<div className='absolute inset-0 flex items-center justify-center bg-black/70'>
								<div className='h-8 w-8 animate-spin rounded-full border-2 border-white border-t-transparent' />
								{/* Immersive has hidden the step header, so this is the only
								    way back while the stream comes up — without it a slow
								    camera traps the user on a black screen. */}
								{immersive && (
									// Where the top bar's back control will be, so it does not
									// move when the camera comes up.
									<BackButton
										onClick={handleBack}
										className='absolute'
										style={{ top: safeTop(topBarTop(0)), insetInlineStart: SIDE_MARGIN }}
									/>
								)}
								{/* The desktop window's header (and its close) is hidden too. */}
								{immersive && desktopCamera && flowClose && (
									<CloseButton
										onClick={flowClose}
										className='absolute'
										style={{ top: safeTop(topBarTop(0)), insetInlineEnd: SIDE_MARGIN }}
									/>
								)}
							</div>
						)}

						{camera.error && (
							<div className='absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 p-6 text-center text-white'>
								{camera.permissionDenied ?
									<>
										<p className='text-sm font-medium'>
											{t("uploadDocument.camera.denied")}
										</p>
										<p className='text-xs text-white/80'>
											{t(
												showUploadFallback ?
													"uploadDocument.camera.deniedHintUpload"
												:	"uploadDocument.camera.deniedHint",
											)}
										</p>
									</>
								:	<p className='text-sm'>{camera.error}</p>}
								<div className='flex gap-2'>
									<Button
										variant='outline'
										size='sm'
										onClick={() => camera.restart("environment")}
										className='border-white/30 text-white'>
										{t("uploadDocument.tryAgain")}
									</Button>
									{showUploadFallback && (
										<Button
											variant='outline'
											size='sm'
											onClick={openUpload}
											className='border-white/30 text-white gap-1'>
											<Upload className='h-3.5 w-3.5' /> {t("common.upload")}
										</Button>
									)}
								</div>
							</div>
						)}

						{captureZoom && (
							<CaptureZoomTransition
								{...captureZoom}
								onDone={finishCaptureZoom}
							/>
						)}
					</div>

					{/* Below-camera chrome. All of it is carried by the immersive
					    overlay instead — the hint and lighting warning become the bar's
					    hint line, and the upload link becomes its gallery control. */}
					{/* Kept in place but hidden during the turn-over, so nothing moves
					    when it ends. */}
					{!immersive && (
						<p
							aria-hidden={turningOver || undefined}
							className={cn('text-center text-xs text-muted-foreground', turningOver && 'invisible')}>
							{t("uploadDocument.camera.autoCaption")}
						</p>
					)}

					{/* Only "too bright" here: "too dark" is the instruction inside the
					    box already (the framing gate's moreLight hint), so a tip
					    beneath it would say the same thing twice. */}
					{!immersive && isBright && !turningOver && (
						<div className='flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800 animate-lighting-in dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-400'>
							<svg
								xmlns='http://www.w3.org/2000/svg'
								width='14'
								height='14'
								viewBox='0 0 24 24'
								fill='none'
								stroke='currentColor'
								strokeWidth='2'
								strokeLinecap='round'
								strokeLinejoin='round'
								className='mt-0.5 shrink-0'>
								<path d='M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5' />
								<path d='M9 18h6M10 22h4' />
							</svg>
							<span>
								{t("uploadDocument.camera.tooBright")}
							</span>
						</div>
					)}

					{/* The feed has no colour and another camera is attached: the
					    instruction in the frame says why, this opens the next one. */}
					{!immersive && noColour && camera.canSwitch && !turningOver && (
						<Button variant='outline' className='h-11 w-full gap-2' onClick={camera.switchCamera}>
							<SwitchCamera className='h-4 w-4' aria-hidden />
							{t("general.camera.switch")}
						</Button>
					)}

					{allowUpload && !immersive && (
						<div
							aria-hidden={turningOver || undefined}
							className={cn('flex items-center justify-center gap-1.5 text-xs text-muted-foreground', turningOver && 'invisible')}>
							<span>{t("uploadDocument.camera.havingTrouble")}</span>
							<button
								type='button'
								onClick={openUpload}
								className='inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:underline'>
								<Upload className='h-3 w-3' />
								{t("uploadDocument.camera.uploadInstead")}
							</button>
						</div>
					)}
					{!immersive && !turningOver && pinnedSampleOffer()}
				</div>
			)}

			{/* While the OS file picker is open: the camera's box with its last
          frame held still and dimmed, so the picker opens over the camera with
          no screen of its own (user, 2026-12-11). A tap on it goes back to the
          camera, for a browser that never says the picker was cancelled. */}
			{!uploadOnly && pauseForCrop && !cropperSrc && (phase === "front" || phase === "back") && (
				<button
					type='button'
					onClick={cancelUpload}
					aria-label={t("uploadDocument.camera.backToCamera")}
					data-picker-frame=''
					className='relative block w-full overflow-hidden rounded-xl border border-border bg-black focus:outline-none focus-visible:ring-2 focus-visible:ring-ring'
					style={{ aspectRatio: "16/10", maxWidth: "calc((100dvh - 21rem) * 1.6)", marginInline: "auto" }}>
					{pickerFrame ? (
						<img src={pickerFrame} alt='' aria-hidden className='h-full w-full object-cover opacity-50' />
					) : null}
				</button>
			)}

			{isCompressing && (
				<p className='text-center text-xs text-muted-foreground'>
					{t("uploadDocument.compressing")}
				</p>
			)}
		</div>
	);
}

// ---------------------------------------------------------------------------
// CaptureZoomTransition
// ---------------------------------------------------------------------------

/**
 * Plays a short "the camera zoomed onto your document" animation: the frozen
 * full live frame (rendered object-cover, exactly as the user just saw it) pans
 * and scales so the detected card rectangle expands to fill the frame, then
 * hands off to the cropped still. A quick white shutter flash sells the capture.
 *
 * The transform is derived from the object-cover mapping between video pixels
 * and the rendered container, so the zoom tracks the real on-screen position of
 * the document.
 */
function CaptureZoomTransition({
	snapshot,
	videoW,
	videoH,
	bounds,
	mirror,
	onDone,
}: CaptureZoomState & { onDone: () => void }) {
	const containerRef = useRef<HTMLDivElement | null>(null);
	const doneRef = useRef(false);
	const [transform, setTransform] = useState<string>("none");

	const done = useCallback(() => {
		if (doneRef.current) return;
		doneRef.current = true;
		onDone();
	}, [onDone]);

	useEffect(() => {
		const el = containerRef.current;
		if (!el) {
			done();
			return;
		}
		const { width: W, height: H } = el.getBoundingClientRect();
		if (W === 0 || H === 0) {
			done();
			return;
		}

		// object-cover: the frame is uniformly scaled to cover the container, then
		// center-cropped. Map the card's center (video px) to container px.
		const s = Math.max(W / videoW, H / videoH);
		const bcx = bounds.x + bounds.width / 2;
		const bcy = bounds.y + bounds.height / 2;
		let dcx = (bcx - videoW / 2) * s + W / 2;
		const dcy = (bcy - videoH / 2) * s + H / 2;
		// When the preview is mirrored, the content is flipped horizontally, so the
		// card's on-screen x is mirrored about the container center too.
		if (mirror) dcx = W - dcx;

		// Zoom so the whole card fits the container (min → "contain" the card),
		// matching the framing of the cropped still we hand off to.
		const z = Math.min(W / (bounds.width * s), H / (bounds.height * s));
		// translate so the card center lands at the container center (origin 50%).
		const tx = -z * (dcx - W / 2);
		const ty = -z * (dcy - H / 2);

		// Start at identity (the live framing), then animate to the zoom on the next
		// frame so the browser registers the transition.
		const raf = requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				setTransform(`translate(${tx}px, ${ty}px) scale(${z})`);
			});
		});

		// Safety net: if transitionend never fires, finish anyway.
		const timer = window.setTimeout(done, 900);
		return () => {
			cancelAnimationFrame(raf);
			window.clearTimeout(timer);
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	return (
		<div ref={containerRef} className='absolute inset-0 z-10 overflow-hidden bg-black'>
			<div
				className='h-full w-full will-change-transform'
				style={{
					transform,
					transformOrigin: "50% 50%",
					transition:
						transform === "none" ?
							undefined
						:	"transform 620ms cubic-bezier(0.22, 1, 0.36, 1)",
				}}
				onTransitionEnd={(e) => {
					if (e.propertyName === "transform") done();
				}}>
				<img
					src={snapshot}
					alt=''
					draggable={false}
					className={cn(
						"h-full w-full object-cover",
						mirror && "transform-[scaleX(-1)]",
					)}
				/>
			</div>
			<div className='pointer-events-none absolute inset-0 bg-white animate-capture-flash' />
		</div>
	);
}

