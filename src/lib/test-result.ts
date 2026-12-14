// The tester's "Test result" pick (2026-12-11): in Sandbox and Development,
// a tester can choose how a verification ends (approved, in review or
// declined) while every step still runs. Core forces the final decision and
// fills the result with matching test data; production never honours it.
//
// The sheet is offered only when Core says so: the server serves
// `testResultPicker: true` (on /config, the workflow's config, the session's
// snapshot and the hosted bootstrap) only while the platform switch is on for
// the organisation and the environment is not Production. The environment is
// the server's (`serverConfig.environment`), never the key prefix, and a
// prop of that name is dropped by the workflow merge (lib/workflow-merge.ts).

/** The results a tester may pick. "Real result" is no pick at all. */
export const TEST_OUTCOMES = ['approved', 'review', 'declined'] as const;
export type TestOutcome = (typeof TEST_OUTCOMES)[number];

/** PURE. Whether a value is one of the pickable results. */
export function isTestOutcome(value: unknown): value is TestOutcome {
  return typeof value === 'string' && (TEST_OUTCOMES as readonly string[]).includes(value);
}

/**
 * PURE. The switch as the server served it, across every source this mount
 * read: `true` when any of them says `true`, otherwise absent (off).
 */
export function servedTestResultPicker(...sources: unknown[]): true | undefined {
  return sources.some((value) => value === true) ? true : undefined;
}

/** PURE. Whether the tester's Test result sheet is offered: served on, and a test environment by the server's word. */
export function testResultPickerShown(served: { environment?: string | null; testResultPicker?: boolean }): boolean {
  if (served.testResultPicker !== true) return false;
  return served.environment === 'SANDBOX' || served.environment === 'DEVELOPMENT';
}

/**
 * PURE. The submission's `testOutcome` field: the pick while the sheet is
 * offered, else nothing (Real result, or a pick restored after the switch
 * went off). The key is omitted, never sent empty.
 */
export function testOutcomeField(
  served: { environment?: string | null; testResultPicker?: boolean },
  pick: TestOutcome | null | undefined,
): { testOutcome?: TestOutcome } {
  return testResultPickerShown(served) && isTestOutcome(pick) ? { testOutcome: pick } : {};
}

/** PURE. A pick read back from saved progress: anything unknown restores as no pick. */
export function restoredTestOutcome(saved: unknown): TestOutcome | null {
  return isTestOutcome(saved) ? saved : null;
}

/** One choice on the Test result sheet: a result, or null for Real result. */
export type TestResultChoice = TestOutcome | null;

/**
 * PURE. The sheet's choices for the environment Core reported, the first being
 * the one selected when it opens (user, 2026-12-12). Sandbox runs on test data
 * whose real result means nothing, so it offers only the three results and
 * opens on Approved; Development keeps Real result, first and selected.
 */
export function testResultChoices(environment: string | null | undefined): readonly TestResultChoice[] {
  return environment === 'SANDBOX' ? TEST_OUTCOMES : [null, ...TEST_OUTCOMES];
}

/**
 * PURE. Whether the tester has answered the sheet for this environment. Real
 * result is not a choice in Sandbox, so a saved or resumed Real result there
 * counts as no pick and Continue asks again.
 */
export function testResultPickMade(
  environment: string | null | undefined,
  chosen: boolean,
  pick: TestOutcome | null | undefined,
): boolean {
  if (!chosen) return false;
  return testResultChoices(environment).includes(isTestOutcome(pick) ? pick : null);
}

/**
 * PURE. Whether the header's tester control (the flask with a dot) shows, to
 * change the pick: the picker is offered (never in the builder preview), the
 * tester has picked, and nothing is submitted yet. Gone on the submitted and
 * result screens.
 */
export function testResultControlShown(flow: {
  served: { environment?: string | null; testResultPicker?: boolean };
  previewMode: boolean;
  chosen: boolean;
  pick: TestOutcome | null | undefined;
  submitted: boolean;
}): boolean {
  if (flow.previewMode || flow.submitted || !testResultPickerShown(flow.served)) return false;
  return testResultPickMade(flow.served.environment, flow.chosen, flow.pick);
}

/** How a result is tinted: on the sheet's rows and on the header control's dot. */
export type TestResultTone = 'success' | 'warning' | 'error' | 'neutral';

/** PURE. A result's tint: green Approved, amber In review, red Declined, neutral Real result. */
export function testResultTone(pick: TestOutcome | null | undefined): TestResultTone {
  if (pick === 'approved') return 'success';
  if (pick === 'review') return 'warning';
  if (pick === 'declined') return 'error';
  return 'neutral';
}
