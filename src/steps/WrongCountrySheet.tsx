"use client";

import React, { useRef } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Globe, SwapHorizontal } from "../components/icons";
import { Button } from "../components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "../components/ui/drawer";
import { WindowDialog } from "../components/WindowDialog";
import { FlagMark } from "../components/CountryFlag";
import { SheetHero } from "../components/SheetParts";
import { regionCountryName } from "../lib/regions";
import { useFlowLanguage } from "../i18n/useFlowLanguage";
import { useDesktopPointer } from "../lib/use-desktop-pointer";
import { cn } from "../lib/utils";
import { useText } from "../i18n";
import {
	wrongCountryComparison,
	wrongCountryCopy,
	type WrongCountrySide,
} from "../lib/document-capture-check";

// A document from another country, as a sheet over the review (user request
// 2026-12-01): the house drawer on a phone, the centred window dialog on a
// desktop, as "Leave verification?" opens. A hero flag of the country the
// document is from, what that means, the two countries side by side, and the
// ways on. Each way on closes the sheet first, then acts. Put away without
// one (a swipe, the scrim, Escape), it leaves WrongCountryReminder in place
// of Continue to bring it back.
//
// Mirrored by the React Native and Flutter SDKs, which draw the same sheet.

/** What the sheet says and offers; the step's handlers, absent where they do not apply. */
export interface WrongCountryOptions {
	/** The country that issued the document (ISO-2), when the server names it. */
	issuer: string | null;
	/** The selected country (ISO-2). */
	picked: string;
	idType: string | null;
	/** The issuing country is one the picker offers (the ID type may still not be). */
	issuerOffered: boolean;
	/** Photos picked from the device: the way on is to upload one, not scan it. */
	uploadOnly: boolean;
	isBusy: boolean;
	/** Switch to the document's own country, keeping the photos. */
	onSwitchCountry?: () => void;
	/** Start again with a document from the selected country. */
	onScanAnother: () => void;
	/** Back to the country choice; absent when the flow offers one country only. */
	onChangeCountry?: () => void;
}

/** The words of the sheet and its reminder, from the shared copy rules. */
function useWrongCountryCopy(options: WrongCountryOptions) {
	const t = useText();
	const { code: language } = useFlowLanguage();
	const countryName = (code: string) => regionCountryName(code, language);
	const switchCountry = options.issuer ? options.onSwitchCountry : undefined;
	const copy = wrongCountryCopy(
		{
			issuer: options.issuer,
			picked: options.picked,
			idType: options.idType,
			canSwitch: !!switchCountry,
			issuerOffered: options.issuerOffered,
			canChangeCountry: !!options.onChangeCountry,
		},
		t,
		countryName,
	);
	return { t, copy, switchCountry, countryName };
}

export function WrongCountrySheet({
	open,
	onDismiss,
	returnFocusRef,
	...options
}: WrongCountryOptions & {
	open: boolean;
	/** Put away without an action. */
	onDismiss: () => void;
	/** Where the focus goes back to when the sheet is put away (See options). */
	returnFocusRef: React.RefObject<HTMLElement | null>;
}) {
	const desktop = useDesktopPointer();
	const firstActionRef = useRef<HTMLButtonElement>(null);
	// An action moves the screen on (or raises the next problem), so the focus
	// is not sent back to See options after one.
	const actedRef = useRef(false);

	const focusFirstAction = (event: Event) => {
		event.preventDefault();
		actedRef.current = false;
		firstActionRef.current?.focus();
	};
	const returnFocus = (event: Event) => {
		event.preventDefault();
		if (!actedRef.current) returnFocusRef.current?.focus();
	};
	const act = (handler: () => void) => () => {
		actedRef.current = true;
		onDismiss();
		handler();
	};
	const onOpenChange = (next: boolean) => {
		if (!next) onDismiss();
	};

	const body = (shape: "sheet" | "dialog") => (
		<WrongCountrySheetBody shape={shape} firstActionRef={firstActionRef} act={act} {...options} />
	);

	if (desktop) {
		return (
			<WindowDialog
				open={open}
				role='dialog'
				onOpenChange={onOpenChange}
				onOpenAutoFocus={focusFirstAction}
				onCloseAutoFocus={returnFocus}>
				{body("dialog")}
			</WindowDialog>
		);
	}
	return (
		// No background scaling: it opens over the flow's own window.
		<Drawer open={open} direction='bottom' shouldScaleBackground={false} onOpenChange={onOpenChange}>
			<DrawerContent
				role='dialog'
				direction='bottom'
				onOpenAutoFocus={focusFirstAction}
				onCloseAutoFocus={returnFocus}
				// The drawer slides on transitions of its own; with reduced motion
				// it arrives and leaves at once.
				className='max-h-[85%] motion-reduce:[transition-duration:1ms]! motion-reduce:[animation-duration:1ms]!'>
				<div className='min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6 pt-1'>{body("sheet")}</div>
			</DrawerContent>
		</Drawer>
	);
}

/**
 * The sheet's content, centred: the hero flag, the title and the line under
 * it, the comparison when the document's country is known, and the actions
 * stacked full width. Exported for its tests (a portal does not render on
 * the server).
 */
export function WrongCountrySheetBody({
	shape,
	firstActionRef,
	act = (handler) => handler,
	...options
}: WrongCountryOptions & {
	shape: "sheet" | "dialog";
	firstActionRef?: React.Ref<HTMLButtonElement>;
	/** Wraps each action (close the sheet, then run it). */
	act?: (handler: () => void) => () => void;
}) {
	const { t, copy, switchCountry, countryName } = useWrongCountryCopy(options);
	const { issuer, picked, idType, uploadOnly, isBusy, onScanAnother, onChangeCountry } = options;
	const comparison = wrongCountryComparison({ issuer, picked, idType }, t, countryName);
	const Title = shape === "dialog" ? DialogPrimitive.Title : DrawerTitle;
	const Description = shape === "dialog" ? DialogPrimitive.Description : DrawerDescription;
	const issuerName = issuer ? countryName(issuer) : "";

	return (
		// The chip intro's opening (2026-12-02, as the mobile SDKs): the
		// document's flag in a soft ring (or the globe in the hero's two), then
		// the title and its line, left-aligned.
		<div className='flex flex-col items-start text-start'>
			{issuer ?
				<span
					aria-hidden
					data-wrong-country='hero-flag'
					className='flex h-24 w-24 items-center justify-center rounded-full bg-primary/[0.08]'>
					<FlagMark code={issuer} size='lg' />
				</span>
			:	<span aria-hidden data-wrong-country='hero-globe'>
					<SheetHero icon={Globe} />
				</span>
			}

			<Title className='mt-4 font-heading text-2xl font-semibold tracking-normal text-foreground'>
				{copy.title}
			</Title>
			<Description className='mt-1 text-pretty text-base text-muted-foreground'>
				{copy.body}
			</Description>

			{/* Two centred columns, so a long name wraps under its flag rather
			    than being cut. The swap circle sits at the flags' height: its 2px
			    top margin puts its centre (2 + 16) on theirs (36 / 2). Its track
			    is 0 wide and its margins pull it 16px either way, so it overhangs
			    the gaps beside the flags (the names start below it) and each
			    column keeps 116px at 320px wide: room for "Central African" on
			    one line (101px) and "Your driver's licence" (112px). */}
			{comparison && (
				<dl
					data-wrong-country='comparison'
					className='mt-6 grid w-full grid-cols-[minmax(0,1fr)_0px_minmax(0,1fr)] items-start gap-2 rounded-2xl bg-surface-soft p-4 text-center'>
					<ComparisonSide side={comparison.picked} />
					<span
						aria-hidden
						data-wrong-country='swap'
						className='-mx-4 mt-0.5 flex h-8 w-8 items-center justify-center self-start rounded-full bg-background ring-1 ring-border'>
						<SwapHorizontal className='h-4 w-4 text-muted-foreground' />
					</span>
					<ComparisonSide side={comparison.document} />
				</dl>
			)}

			{/* Each label fits one line at 320px (272px inside the sheet, 206px
			    beside the 24px flag); none is truncated. Only Switch to a long
			    name (Central African Republic) cannot fit, and that one wraps to
			    a second line rather than being cut. */}
			<div className='mt-6 flex w-full flex-col gap-2'>
				{switchCountry && (
					<Button
						ref={firstActionRef}
						data-wrong-country='switch'
						className='h-auto min-h-12 w-full gap-2 whitespace-normal py-2'
						onClick={act(switchCountry)}
						disabled={isBusy}>
						<FlagMark code={issuer} size='xs' />
						<span className='min-w-0 text-balance leading-5'>
							{t("uploadDocument.check.switchCountry", { country: issuerName })}
						</span>
					</Button>
				)}
				{/* The flag says which country; the words stay short. */}
				<Button
					ref={switchCountry ? undefined : firstActionRef}
					data-wrong-country='scan'
					variant={switchCountry ? "outline" : "default"}
					className='h-12 w-full gap-2'
					onClick={act(onScanAnother)}
					disabled={isBusy}>
					<FlagMark code={picked} size='xs' />
					{t(uploadOnly ? "uploadDocument.check.uploadFrom" : "uploadDocument.check.scanFrom")}
				</Button>
				{onChangeCountry && (
					<Button
						data-wrong-country='choose'
						variant='ghost'
						className='h-12 w-full'
						onClick={act(onChangeCountry)}
						disabled={isBusy}>
						{t("uploadDocument.check.chooseCountry")}
					</Button>
				)}
			</div>
		</div>
	);
}

/** One country in the comparison, centred: its flag, the caption under it, then the name, on up to two lines. */
function ComparisonSide({ side }: { side: WrongCountrySide }) {
	return (
		<div className='flex min-w-0 flex-col items-center'>
			<span aria-hidden className='flex'>
				<FlagMark code={side.code} size='ms' />
			</span>
			<dt className='mt-2 text-center text-xs leading-4 text-muted-foreground'>{side.caption}</dt>
			<dd
				className='line-clamp-2 w-full break-words text-center text-sm font-medium leading-5 text-foreground'
				title={side.name}>
				{side.name}
			</dd>
		</div>
	);
}

/**
 * Left in place of Continue while the document is from another country: the
 * flag (or a globe when the country is not named), what the sheet said, and
 * See options to bring the sheet back. The sheet sits over it while open.
 */
export function WrongCountryReminder({
	seeOptionsRef,
	onSeeOptions,
	...options
}: WrongCountryOptions & {
	seeOptionsRef?: React.Ref<HTMLButtonElement>;
	onSeeOptions: () => void;
}) {
	const { t, copy } = useWrongCountryCopy(options);
	return (
		<div
			data-wrong-country='reminder'
			className='flex items-center gap-3 rounded-2xl border border-border bg-background p-3 shadow-[0_1px_2px_rgba(18,21,34,0.04)] animate-capture-notice dark:bg-secondary dark:shadow-none'>
			{options.issuer ?
				<span aria-hidden className='flex shrink-0'>
					<FlagMark code={options.issuer} size='sm' />
				</span>
			:	<span
					aria-hidden
					className='flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary'>
					<Globe className='h-4 w-4' />
				</span>
			}
			<p className='line-clamp-2 min-w-0 flex-1 text-sm font-semibold leading-snug text-foreground'>{copy.title}</p>
			<button
				ref={seeOptionsRef}
				type='button'
				data-wrong-country='see-options'
				onClick={onSeeOptions}
				className={cn(
					"-my-1 inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-semibold text-primary transition-colors",
					"hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
				)}>
				{t("uploadDocument.check.seeOptions")}
			</button>
		</div>
	);
}
