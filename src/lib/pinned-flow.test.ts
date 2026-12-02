import { describe, expect, it } from 'vitest';
import { pinnedFlowOf } from './pinned-flow';
import type { WorkflowResolutionResponse } from '../services/api';

// A resumed session runs the version it is pinned to (2026-12-02): pinned at
// v56 with a bank step, resolved at v61 without one, the SDK must walk v56.
const flow = {
  workflow: { id: 'wf_1', name: 'Flow', version: 61 },
  config: { country: 'NG' },
  environment: 'DEVELOPMENT',
  idTypes: [],
} as unknown as WorkflowResolutionResponse;
const pinnedConfig = { country: 'NG', bankAccount: { enabled: true } } as never;

describe('pinnedFlowOf', () => {
  it('swaps in the session config when a resumed session is pinned to another version', () => {
    const out = pinnedFlowOf(flow, { resumed: true, workflowVersion: 56, configSnapshot: pinnedConfig });
    expect(out?.config).toEqual({ country: 'NG', bankAccount: { enabled: true } });
    expect(out?.workflow.version).toBe(56);
    expect(out?.idTypes).toBe(flow.idTypes);
  });

  it('carries the pinned applicant workflow, null included', () => {
    expect(pinnedFlowOf(flow, { resumed: true, workflowVersion: 56, configSnapshot: pinnedConfig, applicantWorkflow: null })?.applicantWorkflow).toBeNull();
  });

  it('changes nothing for a fresh session, the same version, no version or no snapshot', () => {
    expect(pinnedFlowOf(flow, { resumed: false, workflowVersion: 56, configSnapshot: pinnedConfig })).toBeNull();
    expect(pinnedFlowOf(flow, { resumed: true, workflowVersion: 61, configSnapshot: pinnedConfig })).toBeNull();
    expect(pinnedFlowOf(flow, { resumed: true, workflowVersion: null, configSnapshot: pinnedConfig })).toBeNull();
    expect(pinnedFlowOf(flow, { resumed: true, workflowVersion: 56 })).toBeNull();
  });
});
