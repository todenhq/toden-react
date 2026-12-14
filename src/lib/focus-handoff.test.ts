import { describe, expect, it } from 'vitest';
import { createFocusWatch, focusTargetAfterResend, holdsFocus } from './focus-handoff';

// The resend control's focus hand-off (A5), on fake nodes: the package has no
// DOM test environment. A node "holds focus" when its root (a shadow root or
// the document) names it as the active element.

function fakeNode() {
  const root: { activeElement: unknown } = { activeElement: null };
  const node = { getRootNode: () => root };
  return { node, focus: () => { root.activeElement = node; }, blur: () => { root.activeElement = null; } };
}

describe('holdsFocus', () => {
  it('reads the active element of the node\'s own root, never the document', () => {
    const a = fakeNode();
    expect(holdsFocus(a.node)).toBe(false);
    a.focus();
    expect(holdsFocus(a.node)).toBe(true);
    expect(holdsFocus(null)).toBe(false);
    expect(holdsFocus({})).toBe(false);
  });
});

describe('createFocusWatch', () => {
  it('reports a button that leaves the tree while it holds focus, once', () => {
    const watch = createFocusWatch();
    const a = fakeNode();
    watch.ref(a.node);
    a.focus();
    watch.ref(null);
    expect(watch.takeLost()).toBe(true);
    expect(watch.takeLost()).toBe(false);
  });

  it('says nothing when the button leaves without focus', () => {
    const watch = createFocusWatch();
    const a = fakeNode();
    watch.ref(a.node);
    watch.ref(null);
    expect(watch.takeLost()).toBe(false);
  });

  it('says nothing for a button that stays (a countdown is the same button)', () => {
    const watch = createFocusWatch();
    const a = fakeNode();
    watch.ref(a.node);
    a.focus();
    expect(watch.takeLost()).toBe(false);
  });
});

describe('focusTargetAfterResend', () => {
  it('is the code field when it can take a code, else the primary button', () => {
    expect(focusTargetAfterResend('enabled', true)).toBe('code');
    expect(focusTargetAfterResend('enabled', false)).toBe('code');
    expect(focusTargetAfterResend('disabled', true)).toBe('primary');
    expect(focusTargetAfterResend('none', true)).toBe('primary');
  });

  it('is never a disabled button: the step heading takes it then (M5R2-07)', () => {
    expect(focusTargetAfterResend('disabled', false)).toBe('heading');
    expect(focusTargetAfterResend('none', false)).toBe('heading');
  });
});
