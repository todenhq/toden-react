"use client";

import { SubmittingScreen } from "./SubmittedScreens";
import { useText } from "../i18n";
import { inSentence } from "../components/ready-primer-content";

/**
 * What the step shows while a scan moves straight on, with the review screen
 * switched off: the photo is uploading and being checked, and there is nothing
 * to do. A problem brings the review back.
 */
export function DocumentHandover({
	retryInfo,
	documentName,
}: {
	retryInfo: { attempt: number; total: number } | null;
	/** The chosen ID's short name, so the title names it: "Checking your passport" (2026-12-08). */
	documentName: string;
}) {
	const t = useText();
	return (
		<SubmittingScreen
			title={t("uploadDocument.handover.title", { document: inSentence(documentName) })}
			description={
				retryInfo ?
					t("uploadDocument.review.retrying", { attempt: retryInfo.attempt, total: retryInfo.total })
				:	t("uploadDocument.handover.description")
			}
		/>
	);
}
