"use client";

import { useId, useRef, useState } from "react";
import { TriangleAlert, ImageUp, RotateCcw } from '../components/icons';
import { Button } from "../components/ui/button";
import { cn } from "../lib/utils";
import { useText } from "../i18n";
import {
	canContinueAnyway,
	captureFooter,
	captureProblemMessages,
	captureProblemSides,
	captureRetakeLabel,
	wrongCountryIssuer,
	type CaptureProblem,
	type CaptureSide,
} from "../lib/document-capture-check";
import { WrongCountryReminder, WrongCountrySheet, type WrongCountryOptions } from "./WrongCountrySheet";

// The review footer when the capture check found a photo the verification could
// not read. Retaking is the primary action; a face or barcode detector can
// miss, so continuing with the photos as they are stays one tap away. A cut-off
// document offers no way past: the verification would fail it.
//
// A document from another country opens a sheet over the review instead
// (WrongCountrySheet.tsx, user request 2026-12-01). It is not a bad photo, so
// it is not drawn as a warning: it says which country the document is from and,
// when the flow offers that country with the same ID, switches to it in one tap
// with the photos kept. Put away, the sheet leaves a one-line reminder here in
// place of Continue. No retake of the same document can fix it, so there is no
// "Continue anyway". Other problems found beside it wait for the switch, which
// raises them here (lib/document-capture-check.ts, captureFooter).

/** Every action is a full-width row at least 44px tall (the Button is 48). */
const ACTION = "w-full gap-2";

export function DocumentCaptureWarning(props: {
	problems: CaptureProblem[];
	/** Photos picked from the device are replaced, not retaken. */
	uploadOnly: boolean;
	isBusy: boolean;
	onRetake: (side: CaptureSide) => void;
	onContinueAnyway: () => void;
	/** The selected country (ISO-2), for the wrong-country sheet. */
	pickedCountry?: string;
	/** The ID type the photos are of, for the word the sheet uses ("passport"). */
	idType?: string | null;
	/** The issuing country is one the picker offers (the ID type may still not be). */
	issuerOffered?: boolean;
	/** Switch to the document's own country, keeping the photos; absent when it cannot. */
	onSwitchCountry?: () => void;
	/** Start again with a document from the selected country. */
	onScanAnother?: () => void;
	/** Back to the country choice; absent when the flow offers one country only. */
	onChangeCountry?: () => void;
}) {
	return captureFooter(props.problems, false).kind === "wrong_country" ?
			<WrongCountryPanel {...props} />
		:	<CaptureProblemsNotice {...props} />;
}

function WrongCountryPanel({
	problems,
	uploadOnly,
	isBusy,
	onRetake,
	pickedCountry = "",
	idType = null,
	issuerOffered = false,
	onSwitchCountry,
	onScanAnother,
	onChangeCountry,
}: Parameters<typeof DocumentCaptureWarning>[0]) {
	// Put away for this answer of the check only: a new check (a new problems
	// list) opens the sheet again.
	const [dismissedFor, setDismissedFor] = useState<CaptureProblem[] | null>(null);
	const footer = captureFooter(problems, dismissedFor === problems);
	const sheetOpen = footer.kind === "wrong_country" && footer.sheetOpen;
	const seeOptionsRef = useRef<HTMLButtonElement>(null);
	const options: WrongCountryOptions = {
		issuer: wrongCountryIssuer(problems),
		picked: pickedCountry,
		idType,
		issuerOffered,
		uploadOnly,
		isBusy,
		onSwitchCountry,
		onScanAnother: onScanAnother ?? (() => onRetake("front")),
		onChangeCountry,
	};

	return (
		<>
			<WrongCountryReminder {...options} seeOptionsRef={seeOptionsRef} onSeeOptions={() => setDismissedFor(null)} />
			<WrongCountrySheet
				{...options}
				open={sheetOpen}
				onDismiss={() => setDismissedFor(problems)}
				returnFocusRef={seeOptionsRef}
			/>
		</>
	);
}

function CaptureProblemsNotice({
	problems,
	uploadOnly,
	isBusy,
	onRetake,
	onContinueAnyway,
}: Parameters<typeof DocumentCaptureWarning>[0]) {
	const t = useText();
	const titleId = useId();
	const sides = captureProblemSides(problems);
	const RetakeIcon = uploadOnly ? ImageUp : RotateCcw;

	return (
		<div className='animate-capture-notice space-y-3'>
			{/* Amber ink on an amber wash, both shades chosen for AA contrast in
			    light and dark rather than the bright warning token. */}
			<div
				role='alert'
				aria-labelledby={titleId}
				className='flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-50'>
				<span
					aria-hidden
					className='flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300'>
					<TriangleAlert className='h-4 w-4' />
				</span>
				<div className='min-w-0 flex-1 pt-1'>
					<p id={titleId} className='text-sm font-semibold leading-snug'>
						{t("uploadDocument.check.title")}
					</p>
					<ul className='mt-1 space-y-1 text-sm leading-relaxed text-amber-900 dark:text-amber-100/90'>
						{captureProblemMessages(problems, t).map((message) => (
							<li key={message}>{message}</li>
						))}
					</ul>
				</div>
			</div>

			<div className={cn("grid gap-2", sides.length > 1 && "grid-cols-2")}>
				{sides.map((side, index) => (
					<Button
						key={side}
						variant={index === 0 ? "default" : "outline"}
						className={ACTION}
						onClick={() => onRetake(side)}
						disabled={isBusy}>
						<RetakeIcon className='h-4 w-4' aria-hidden />
						{captureRetakeLabel(side, uploadOnly, t)}
					</Button>
				))}
			</div>

			{canContinueAnyway(problems) && (
				<Button variant='outline' className={ACTION} onClick={onContinueAnyway} disabled={isBusy}>
					{t("common.continueAnyway")}
				</Button>
			)}
		</div>
	);
}
