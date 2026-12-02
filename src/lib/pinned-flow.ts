import type { StartSessionResponse, WorkflowResolutionResponse } from '../services/api';

/**
 * The flow a resumed session runs (user decision 2026-12-02).
 *
 * Core pins every session to the published workflow version it was started
 * with, and /verify judges the submission by that pinned config. A mount
 * resolves the LATEST version first, so when the org republished in between,
 * a resumed attempt walked the new flow and was judged by the old one (a bank
 * step pinned at v56 and gone at v61 ended in "This verification flow needs
 * your bank account"). /session/start serves the pinned config in the same
 * shape as the workflow route, with its version, and this swaps it in.
 *
 * Null when nothing changes: a fresh session, the same version, a session
 * with no version (a prop-configured mount, a legacy row) or no snapshot.
 */
export function pinnedFlowOf(
  flow: WorkflowResolutionResponse,
  started: Pick<StartSessionResponse, 'resumed' | 'workflowVersion' | 'configSnapshot' | 'applicantWorkflow'>,
): WorkflowResolutionResponse | null {
  const pinned = started.workflowVersion;
  if (!started.resumed || pinned == null || !started.configSnapshot) return null;
  if (pinned === flow.workflow?.version) return null;
  return {
    ...flow,
    workflow: { ...flow.workflow, version: pinned },
    config: started.configSnapshot as unknown as WorkflowResolutionResponse['config'],
    ...(started.applicantWorkflow !== undefined ? { applicantWorkflow: started.applicantWorkflow } : {}),
  };
}
