// The platform's remote off switch for the camera colour check
// (lib/camera-colour.ts, hooks/useCameraColour.ts).
//
// The check refuses a camera feed with no colour before the liveness and
// before a document photo. A false refusal would block honest people, so the
// platform can switch it off for an organisation: Core then serves
// `cameraColourCheck: false` with the flow's config (the workflow route,
// /session/start and the hosted bootstrap, each on the config snapshot) and on
// /config. Switched on, the field is absent (`true` is read as on too).
//
// It is a platform safety switch, never an integrator option: it is read only
// from what the server serves, kept on the resolved server config
// (ServerSdkConfig.cameraColourCheck), and a prop of that name is dropped by
// the workflow merge (lib/workflow-merge.ts).

/**
 * PURE. The switch as the server served it, across every source this mount
 * read: `false` when any of them says `false`, otherwise absent (on).
 */
export function servedCameraColourCheck(...sources: unknown[]): false | undefined {
  return sources.some((value) => value === false) ? false : undefined;
}

/** PURE. Whether the colour check runs, for a served switch value. Only `false` switches it off. */
export function cameraColourCheckOn(served: unknown): boolean {
  return served !== false;
}
