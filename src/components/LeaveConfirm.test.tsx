import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { LeaveConfirmBody } from './LeaveConfirm';
import { DEFAULT_TEXTS } from '../i18n/catalogue';
import { CUSTOMISABLE_KEYS } from '../i18n/customisable';
import { GENERAL_LEAVE_TEXTS } from '../i18n/groups/general-leave';
import {
  asksBeforeLeaving,
  closeOnce,
  closeRequest,
  fromAlertDialog,
  leaveDescriptionKey,
  progressResumable,
} from '../lib/leave-confirm';
import type { VerificationStep } from '../types/config';

// "Leave verification?" before the flow closes mid-verification (user request
// 2026-11-29): a bottom sheet on a phone, a dialog on a desktop. Pinned on the
// pure decisions in lib/leave-confirm.ts, the rendered question, and the
// modal's source where every way of closing is one line nothing errors without.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

const MID_FLOW: VerificationStep[] = ['id-type', 'document-capture', 'liveness', 'address-collection', 'bank-account'];

describe('when closing asks first', () => {
  it.each(MID_FLOW)('asks mid-flow (%s)', (step) => {
    expect(asksBeforeLeaving({ step, ended: false })).toBe(true);
  });

  it('does not ask on the opening consent screen, before anything is entered', () => {
    expect(asksBeforeLeaving({ step: 'consent', ended: false })).toBe(false);
  });

  it('does not ask once submitted, nor on a screen that ends the flow', () => {
    expect(asksBeforeLeaving({ step: 'submitted', ended: false })).toBe(false);
    expect(asksBeforeLeaving({ step: 'liveness', ended: true })).toBe(false);
  });

  it('does not ask with disableClose, nor in the builder preview', () => {
    expect(asksBeforeLeaving({ step: 'liveness', ended: false, disableClose: true })).toBe(false);
    expect(asksBeforeLeaving({ step: 'liveness', ended: false, previewMode: true })).toBe(false);
  });
});

describe('a request to close', () => {
  it('asks first mid-flow', () => {
    expect(closeRequest({ closable: true, asks: true, asking: false })).toBe('ask');
  });

  it('closes at once where there is nothing to ask', () => {
    expect(closeRequest({ closable: true, asks: false, asking: false })).toBe('leave');
  });

  it('does nothing while the question is up (a second X or Escape), or when closing is off', () => {
    expect(closeRequest({ closable: true, asks: true, asking: true })).toBe('ignore');
    expect(closeRequest({ closable: false, asks: false, asking: false })).toBe('ignore');
    expect(closeRequest({ closable: false, asks: true, asking: false })).toBe('ignore');
  });
});

describe('what it says about their progress', () => {
  it('promises a way back only with a session that saves it', () => {
    expect(progressResumable('ses_1')).toBe(true);
    expect(progressResumable(null)).toBe(false);
    expect(progressResumable('')).toBe(false);
    expect(leaveDescriptionKey(true)).toBe('general.leave.description');
    expect(leaveDescriptionKey(false)).toBe('general.leave.description.unsaved');
  });
});

describe('the question', () => {
  const render = (resumable: boolean, shape: 'sheet' | 'dialog' = 'sheet') =>
    renderToStaticMarkup(
      <DialogPrimitive.Root open>
        <LeaveConfirmBody shape={shape} resumable={resumable} onStay={vi.fn()} onLeave={vi.fn()} />
      </DialogPrimitive.Root>,
    );

  it('reads its title, its line and its two answers, Keep going first', () => {
    const html = render(true);
    expect(html).toContain('Leave verification?');
    expect(html).toContain('Your progress is saved, so you can come back and finish later.');
    expect(html.indexOf('data-leave="stay"')).toBeLessThan(html.indexOf('data-leave="leave"'));
    expect(html).toMatch(/data-leave="stay"[^>]*>Keep going</);
    expect(html).toMatch(/data-leave="leave"[^>]*>Leave</);
  });

  it('says progress is lost where nothing saves it', () => {
    expect(render(false)).toContain("Your progress won&#x27;t be saved, so you&#x27;ll need to start again.");
  });

  it('draws Leave as the destructive answer and Keep going as the primary one', () => {
    const html = render(true);
    expect(html).toMatch(/<button class="[^"]*text-destructive[^"]*" data-leave="leave"/);
    expect(html).toMatch(/<button class="[^"]*bg-primary [^"]*" data-leave="stay"/);
  });

  it('keeps both answers at a 48px touch target', () => {
    expect(render(true).match(/h-12 w-full/g)?.length).toBe(2);
  });

  it('sits side by side on a desktop, Keep going on the right', () => {
    expect(render(true, 'dialog')).toContain('flex flex-row-reverse');
  });

  it('is an alert dialog that hands focus to Keep going, in both shapes', () => {
    const source = read('components/LeaveConfirm.tsx');
    expect(source.match(/role="alertdialog"/g)?.length).toBe(2);
    expect(source.match(/onOpenAutoFocus=\{focusStay\}/g)?.length).toBe(2);
    expect(source).toContain('stayRef.current?.focus({ preventScroll: true })');
    // A swipe, the backdrop and Escape are all "keep going".
    expect(source.match(/!next && onStay\(\)/g)?.length).toBe(2);
    // The same desktop test as the address book's questions.
    expect(source).toContain('const desktop = useDesktopPointer();');
  });
});

describe('every way of closing the modal goes through it', () => {
  const modal = read('components/VerificationModal.tsx');

  it('the header X', () => {
    expect(modal).toMatch(/dismissBlocked=\{dismissBlocked\}\s+onClose=\{requestClose\}/);
  });

  it('a full-screen camera X', () => {
    expect(modal).toContain('<ImmersiveCloseContext.Provider value={dismissBlocked ? null : requestClose}>');
  });

  it('Escape and a click on the overlay', () => {
    expect(modal).toContain('onOpenChange={(isOpen) => { if (!isOpen) requestClose(); }}');
  });

  it('Leave closes as the X always did, once', () => {
    expect(modal).toMatch(/const leave = useCallback\(\(\) => \{\s+if \(leftRef\.current\) return;\s+leftRef\.current = true;\s+setLeaving\(true\);\s+setAskingLeave\(false\);\s+closeByApplicant\(\);/);
  });

  it('the screens that end the flow still close at once', () => {
    expect(modal).toContain('<ConfigErrorScreen message={configError} onClose={closeByApplicant} />');
    expect(modal).toContain('onClose={disableClose ? undefined : closeByApplicant}');
  });

  it('asks only where lib/leave-confirm says so', () => {
    expect(modal).toMatch(/asksBeforeLeaving\(\{\s+step: state\.currentStep,\s+ended: blocked,\s+previewMode: config\.previewMode,\s+disableClose,/);
  });
});

describe('the host hears a close once', () => {
  it('a close reported again before the modal has gone is the same close', () => {
    const once = closeOnce();
    expect(once.take()).toBe(true);
    // A second click on the X while the modal animates out.
    expect(once.take()).toBe(false);
    once.reopen();
    expect(once.take()).toBe(true);
  });

  it('every close reaches the host through the one guarded handler', () => {
    const entry = read('Verification.tsx');
    expect(entry).toMatch(/const handleClose = useCallback\(\(\) => \{\s+if \(!closeOnceRef\.current\.take\(\)\) return;\s+dispatch\(\{ type: 'CLOSE_MODAL' \}\);\s+onClose\?\.\(\);/);
    expect(entry).toContain('if (state.isOpen) closeOnceRef.current.reopen();');
    // The modal and every step (the submitted screen's Done) close through it.
    expect(entry).toContain('<VerificationModal open={state.isOpen} onClose={handleClose}');
    expect(entry).toContain('onClose={handleClose}\n      onError={onError}');
    // Inside the modal, every way out is closeByApplicant, which calls it once.
    const modal = read('components/VerificationModal.tsx');
    expect(modal).toMatch(/const closeByApplicant = useCallback\(\(\) => \{\s+if \(state\.currentStep !== 'submitted'\) recordJourneyEvent\('flow_closed'\);\s+onClose\(\);/);
    expect(modal.match(/\bonClose\(\)/g)?.length).toBe(1);
  });
});

describe('Escape in the question over the camera', () => {
  it('is the question\'s, not the camera\'s back', () => {
    const inside = { composedPath: () => [{ getAttribute: (n: string) => (n === 'role' ? 'alertdialog' : null) }] as unknown as EventTarget[] };
    const outside = { composedPath: () => [{ getAttribute: () => null }] as unknown as EventTarget[] };
    expect(fromAlertDialog(inside)).toBe(true);
    expect(fromAlertDialog(outside)).toBe(false);
    expect(fromAlertDialog({})).toBe(false);
    expect(read('components/PhotoCamera.tsx')).toContain('if (fromAlertDialog(event)) return;');
  });
});

describe('its texts', () => {
  it('are catalogue keys the editor does not list (its 300 cap)', () => {
    for (const { key, default: text } of GENERAL_LEAVE_TEXTS) {
      expect(DEFAULT_TEXTS[key], key).toBe(text);
      expect(CUSTOMISABLE_KEYS.has(key), key).toBe(false);
    }
  });

  it('carry no em dash', () => {
    expect(GENERAL_LEAVE_TEXTS.filter((e) => e.default.includes('—'))).toEqual([]);
  });
});
