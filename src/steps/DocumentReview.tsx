"use client";

import { useEffect, useId, useState } from "react";
import { Check, RefreshCw } from '../components/icons';
import { DocumentTile, type TileFace } from "../components/DocumentTile";
import { DocumentViewer, type ViewerPage } from "../components/DocumentViewer";
import { SideTabs } from "../components/SideTabs";
import { flickSide, tabTurnWay, type TurnWay } from "../lib/card-flip";
import { useText } from "../i18n";
import { type CaptureSide } from "../lib/document-capture-check";
import { CARD_GUIDE_ASPECT } from "../lib/document-guide";

// ─── Document review ──────────────────────────────────────────────────────────
// What the user sees once their document is captured, drawn as the console's
// result page draws a document (user, 2026-12-09):
//   • ONE card (components/DocumentTile) at the column's width: the photo in
//     the document's own shape with a real card's corners and the selfie
//     window's fine ring round it;
//   • a two-sided document has a Front / Back tab above the card
//     (components/SideTabs), and choosing a side turns the card over to it as
//     the capture guide's sample card turns (user: "keep one and add the tab,
//     so clicking on front/back turns the front/back in a cool animation").
//     A sideways flick on the card turns it too, the way the finger went:
//     towards the start of the line the back, towards the end the front, as
//     pages turn. A side with a capture problem carries a warning dot in its
//     tab, and the card opens on it;
//   • retake as a NAMED button under the card, for the side shown;
//   • the action bar PINNED to the bottom, so Continue is always visible;
//   • tap the card to open the viewer (components/DocumentViewer) on the side
//     shown: zoom, pan, rotate the view, and switch between the sides.

interface Side {
	side: CaptureSide;
	src: string;
	label: string;
	onRetake: () => void;
}

interface DocumentReviewProps {
	front: string;
	back?: string | null;
	/** The document's shape, width over height (documentGuideAspect). */
	aspect?: number;
	/** Overlay shown over the card while uploading. */
	uploadOverlay?: React.ReactNode;
	isBusy: boolean;
	onRetakeFront: () => void;
	onRetakeBack: () => void;
	/** "upload" when each side was picked from the device: it is replaced, not retaken. */
	source?: "camera" | "upload";
	/** The sides the capture check found a problem with: their tabs carry a dot, and the card opens on the first. */
	problemSides?: readonly CaptureSide[];
	/** Errors, retry notices and the Continue button — pinned below the images. */
	children: React.ReactNode;
}

export function DocumentReview({
	front,
	back,
	aspect = CARD_GUIDE_ASPECT,
	uploadOverlay,
	isBusy,
	onRetakeFront,
	onRetakeBack,
	source = "camera",
	problemSides,
	children,
}: DocumentReviewProps) {
	const t = useText();
	const panelId = useId();
	const tabsId = useId();
	const [viewing, setViewing] = useState<number | null>(null);
	const uploaded = source === "upload";

	const sides: Side[] = [
		{ side: "front", src: front, label: t("uploadDocument.review.front"), onRetake: onRetakeFront },
		...(back ? [{ side: "back" as const, src: back, label: t("uploadDocument.review.back"), onRetake: onRetakeBack }] : []),
	];
	const isTwoSided = sides.length > 1;

	// The side shown: the first with a problem, else the front.
	const firstProblem = sides.findIndex((s) => problemSides?.includes(s.side));
	// The way the card turned to it: a tab's way, or the finger's for a flick.
	const [side, setSide] = useState<{ shown: number; way?: TurnWay }>({ shown: Math.max(0, firstProblem) });
	const shown = side.shown;
	const setShown = (next: number) => setSide((s) => (s.shown === next ? s : { shown: next, way: tabTurnWay(s.shown, next) }));
	const flick = (way: TurnWay, rtl: boolean) => {
		const next = flickSide(way, rtl);
		setSide((s) => (s.shown === next ? s : { shown: next, way }));
	};
	const problemKey = (problemSides ?? []).join(",");
	useEffect(() => {
		if (firstProblem >= 0) setShown(firstProblem);
		// Only when the problems found change, not on every render.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [problemKey]);
	const current = sides[Math.min(shown, sides.length - 1)];

	const faces: TileFace[] = sides.map((s) => ({
		key: s.side,
		src: s.src,
		alt: t(s.side === 'back' ? 'uploadDocument.sides.photoBack' : 'uploadDocument.sides.photoFront'),
		viewLabel: t(s.side === 'back' ? 'uploadDocument.sides.viewBack' : 'uploadDocument.sides.viewFront'),
	}));
	const pages: ViewerPage[] = sides.map((s) => ({
		key: s.side,
		label: s.label,
		src: s.src,
		alt: t(s.side === 'back' ? 'uploadDocument.sides.enlargedBack' : 'uploadDocument.sides.enlargedFront'),
	}));
	const confirmation = t(
		isTwoSided ?
			uploaded ? "uploadDocument.review.bothAdded" : "uploadDocument.review.bothCaptured"
		: uploaded ? "uploadDocument.review.photoAdded" : "uploadDocument.review.photoCaptured",
	);
	// The button names the side it retakes when there are two.
	const actionLabel =
		!isTwoSided ? t(uploaded ? "uploadDocument.replace" : "common.retake")
		: current.side === "back" ? t(uploaded ? "uploadDocument.replaceBack" : "uploadDocument.retakeBack")
		: t(uploaded ? "uploadDocument.replaceFront" : "uploadDocument.retakeFront");

	const tabs =
		isTwoSided ?
			<div className='flex justify-center'>
				<SideTabs
					tabs={sides.map((s) => ({
						key: s.side,
						label: s.label,
						attention: problemSides?.includes(s.side),
						attentionLabel: t("uploadDocument.review.sideProblem", { side: s.label }),
					}))}
					selected={shown}
					onSelect={setShown}
					label={t("uploadDocument.viewer.sides")}
					panelId={panelId}
					idPrefix={tabsId}
				/>
			</div>
		:	undefined;

	return (
		<div className='relative flex min-h-0 flex-1 flex-col'>
			{/* Confirmation line — says the capture is COMPLETE, which is the thing
			    users were scrolling to find out. */}
			<p className='mb-3 flex items-center justify-center gap-1.5 text-sm font-medium text-foreground'>
				<span className='flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/15'>
					<Check className='h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400' />
				</span>
				{confirmation}
			</p>

			<div className='min-h-0 flex-1 overflow-y-auto'>
				<div data-document-review-card className='mx-auto flex w-full max-w-[30rem] flex-col gap-1'>
					<DocumentTile
						faces={faces}
						shown={shown}
						turnWay={side.way}
						onFlick={isTwoSided ? flick : undefined}
						label={current.label}
						header={tabs}
						aspect={aspect}
						onOpen={() => setViewing(shown)}
						overlay={uploadOverlay}
						frameProps={
							isTwoSided ?
								{ id: panelId, role: "tabpanel", "aria-labelledby": `${tabsId}-${current.side}` }
							:	undefined
						}
					/>

					{/* Retake (or Replace) as a NAMED control under the card, for the side shown. */}
					<button
						type='button'
						onClick={current.onRetake}
						disabled={isBusy}
						className='flex h-11 w-full items-center justify-center gap-1.5 rounded-lg text-sm font-medium text-primary transition-colors hover:bg-primary/10 disabled:opacity-40'>
						<RefreshCw className='h-3.5 w-3.5' />
						{actionLabel}
					</button>
				</div>

				<p className='mt-1 text-center text-xs text-muted-foreground'>
					{t("uploadDocument.review.tapToEnlarge")}
				</p>
			</div>

			{/* Pinned: the action can never end up below the fold. */}
			<div className='shrink-0 pt-4'>{children}</div>

			<DocumentViewer
				pages={pages}
				index={viewing}
				onIndexChange={(i) => {
					// The card follows, so it shows the side last looked at.
					setViewing(i);
					setShown(i);
				}}
				onClose={() => setViewing(null)}
			/>
		</div>
	);
}

/**
 * The front alone, before the back is taken: the same card and viewer as the
 * review, so the first look at a capture is the same as the last.
 */
export function DocumentFrontPreview({ src, aspect = CARD_GUIDE_ASPECT }: { src: string; aspect?: number }) {
	const t = useText();
	const [viewing, setViewing] = useState<number | null>(null);
	return (
		<div className='mx-auto w-full max-w-[30rem]'>
			<DocumentTile
				src={src}
				label={t("uploadDocument.review.front")}
				aspect={aspect}
				viewLabel={t('uploadDocument.sides.viewFront')}
				alt={t('uploadDocument.sides.photoFront')}
				onOpen={() => setViewing(0)}
			/>
			<DocumentViewer
				pages={[{ key: 'front', label: t("uploadDocument.review.front"), src, alt: t('uploadDocument.sides.enlargedFront') }]}
				index={viewing}
				onIndexChange={setViewing}
				onClose={() => setViewing(null)}
			/>
		</div>
	);
}
