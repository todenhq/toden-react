"use client";

import { SubmittingScreen } from "./SubmittedScreens";
import { useText } from "../i18n";
import { inSentence } from "../components/ready-primer-content";

/**
 * What the step shows while a scan moves straight on, with the review screen
 * switched off: the photo is uploading and being checked, and there is nothing
 * to do. A problem brings the review back; a pass shows the tick first.
 */
export function DocumentHandover({
	retryInfo,
	documentName,
	passed = false,
}: {
	retryInfo: { attempt: number; total: number } | null;
	/** The chosen ID's short name, so the title names it: "Checking your passport" (2026-12-08). */
	documentName: string;
	/** The check said yes: the tick shows for the hold before the step moves on. */
	passed?: boolean;
}) {
	const t = useText();
	// Once the check passes, the words say so with the tick: the photos are
	// uploaded and checked, not still being checked (user, 2026-12-11).
	if (passed) {
		return (
			<SubmittingScreen
				title={t("uploadDocument.handover.passedTitle", { document: inSentence(documentName) })}
				description={t("uploadDocument.handover.passedDescription")}
				passed
			/>
		);
	}
	return (
		<SubmittingScreen
			title={t("uploadDocument.handover.title", { document: inSentence(documentName) })}
			description={
				retryInfo ?
					t("uploadDocument.review.retrying", { attempt: retryInfo.attempt, total: retryInfo.total })
				:	t("uploadDocument.handover.description")
			}
			passed={passed}
		/>
	);
}
