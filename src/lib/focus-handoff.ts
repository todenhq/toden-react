// ─── Keeping focus when the resend control leaves the screen ────────────────
//
// The resend control is a button while resend can happen and a note (or
// nothing) once it cannot: a 429 limit or pause, a 404, a 410, or a used-up
// code whose primary button becomes the resend. A keyboard or screen reader
// user on that button would otherwise land on the shadow host or the dialog,
// and the next Tab would start again from the top (review A5).
//
// React detaches a ref before it removes the node, so the node is still in
// its root when the watch asks whether it held focus. The SDK renders inside
// shadow roots, so the active element is read from the node's own root,
// never from `document`. Plain code, so it is tested without a DOM.

interface Rooted {
  getRootNode?: () => unknown;
}

/** The node is the active element of its own root (a shadow root or the document). */
export function holdsFocus(node: Rooted | null | undefined): boolean {
  const root: unknown = node?.getRootNode?.();
  return typeof root === 'object' && root !== null && 'activeElement' in root && root.activeElement === node;
}

/** A ref for the control's button that remembers whether it left while focused. */
export function createFocusWatch() {
  let node: Rooted | null = null;
  let lost = false;
  return {
    ref(next: Rooted | null): void {
      if (next === null && holdsFocus(node)) lost = true;
      node = next;
    },
    /** True once after the button left the tree holding focus. */
    takeLost(): boolean {
      const was = lost;
      lost = false;
      return was;
    },
  };
}

/**
 * Where focus goes: the code field when it can take a code, else the primary
 * button, else (that button is natively disabled while the step is busy, and
 * cannot take focus) the step's heading (review M5R2-07).
 */
export function focusTargetAfterResend(
  codeField: 'none' | 'enabled' | 'disabled',
  primaryUsable: boolean,
): 'code' | 'primary' | 'heading' {
  if (codeField === 'enabled') return 'code';
  return primaryUsable ? 'primary' : 'heading';
}
