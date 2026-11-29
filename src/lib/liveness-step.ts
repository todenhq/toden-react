// Whether the selfie (liveness) step runs for an ID, and where Back lands
// when it did not.
//
// One rule for both directions. The capture screens use it to decide whether
// the last ID goes on to the selfie; every step after the capture uses it to
// decide whether Back retraces through the selfie. They used to disagree: the
// forward rule read the server's per-ID `livenessCheck`, while Back read only
// the workflow's `enableSelfie`, so an ID whose selfie the server switched off
// was sent Back onto a selfie it never took.

/** The config facts the rule reads. */
export interface LivenessStepConfig {
  country?: string;
  /** The workflow's selfie switch. Off means no selfie step at all. */
  enableSelfie?: boolean;
  /** The legacy prop, used only when the server has no row for the ID. */
  enableLiveness?: boolean;
  /** The server's per-ID features, or null when it has no row for the ID. */
  getIdTypeFeatures?: (country: string, idType: string) => { livenessCheck: boolean } | null;
}

/** Whether the selfie step runs after capturing `idType`. */
export function livenessRunsFor(config: LivenessStepConfig, idType: string | null | undefined): boolean {
  if (config.enableSelfie === false) return false;
  const features = idType && config.country ? config.getIdTypeFeatures?.(config.country, idType) : null;
  return features ? features.livenessCheck : config.enableLiveness !== false;
}

/**
 * The ID the capture leg ends on: the one being captured, else (a multi-ID
 * flow, which clears it as each ID is committed) the last one committed. On a
 * multi-ID flow the selfie follows the last ID, so it is that ID's switch.
 * While an ID reopened by Go back is retaken, the last ID is the last one held
 * behind it.
 */
export function captureLegIdType(state: {
  selectedIdType?: string | null;
  multiIdSlots?: ReadonlyArray<{ idType: string }>;
  multiIdHeldSlots?: ReadonlyArray<{ idType: string }>;
}): string | null {
  const held = state.multiIdHeldSlots?.[state.multiIdHeldSlots.length - 1]?.idType;
  return held ?? state.selectedIdType ?? state.multiIdSlots?.[state.multiIdSlots.length - 1]?.idType ?? null;
}

/**
 * The step Back lands on from the first step after the capture leg: the selfie
 * when it ran for the leg's ID, else that ID's evidence screen. On a multi-ID
 * flow the evidence screen is reached through lib/capture-back.ts, which
 * reopens the last ID with its captures.
 */
export function captureLegBackStep(
  config: LivenessStepConfig & {
    getIdTypeDefinition?: (idType: string) => { requiresDocumentCapture?: boolean } | null | undefined;
  },
  state: { selectedIdType?: string | null; multiIdSlots?: ReadonlyArray<{ idType: string }> },
): 'liveness' | 'id-input' | 'document-capture' {
  const idType = captureLegIdType(state);
  if (livenessRunsFor(config, idType)) return 'liveness';
  return idType && config.getIdTypeDefinition?.(idType)?.requiresDocumentCapture === false
    ? 'id-input'
    : 'document-capture';
}
