import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { Drawer as DrawerPrimitive } from 'vaul';
import { describe, expect, it, vi } from 'vitest';
import { PhoneInUseBody } from './PhoneInUseBody';
import { PhoneInUseAnimation } from './PhoneInUse';
import { endPhoneSession, phoneSheetLocked, phoneSheetView } from '../lib/phone-capture-sheet';
import { phoneSessionEnded, PHONE_END_POLL_MS } from '../lib/phone-capture';
import { handBackScreen, HAND_BACK_SCREEN_TITLES } from '../hosted/PhoneHandBack';
import { HANDOFF_TEXTS } from '../i18n/groups/handoff';
import { defaultText } from '../i18n/translate';
import { VerificationApiError } from '../services/api';
import type { DeviceHandoffPhase } from '../hooks/useDeviceHandoff';

// User, 2026-12-12: while the phone has the flow, the computer's sheet shows a
// large calm animation of the phone and is locked; "Use this computer
// instead" asks first, then ends the phone's session, and the phone shows
// that the verification moved back to the computer.

const src = join(new URL('.', import.meta.url).pathname, '..');
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');
const text = (key: string) => HANDOFF_TEXTS.entries.find((entry) => entry.key === key)?.default;

describe('what the sheet shows', () => {
  it.each<[DeviceHandoffPhase, string]>([
    ['creating', 'code'],
    ['waiting', 'code'],
    ['expired', 'code'],
    ['error', 'code'],
    ['opened', 'inUse'],
    ['submitted', 'finished'],
  ])('shows %s as the %s view', (phase, view) => {
    expect(phoneSheetView(phase, false)).toBe(view);
  });

  it('asks "Stop on your phone?" only while the phone has the flow', () => {
    expect(phoneSheetView('opened', true)).toBe('confirm');
    expect(phoneSheetView('waiting', true)).toBe('code');
    expect(phoneSheetView('submitted', true)).toBe('finished');
  });

  it('is locked while the phone works and while asking, and closable before the phone opens it', () => {
    expect(phoneSheetLocked('inUse')).toBe(true);
    expect(phoneSheetLocked('confirm')).toBe(true);
    expect(phoneSheetLocked('code')).toBe(false);
    expect(phoneSheetLocked('finished')).toBe(false);
  });

  it('locks every way of closing in the sheet itself: drag, Escape and a tap outside', () => {
    const sheet = read('components/PhoneCaptureSheet.tsx');
    expect(sheet).toMatch(/dismissible=\{!dismissBlocked\}/);
    expect(sheet).toMatch(/const dismissBlocked = locked \|\|/);
    expect(sheet).toMatch(/onEscapeKeyDown=\{locked \?/);
    expect(sheet).toMatch(/onPointerDownOutside=\{locked \?/);
    expect(sheet).toMatch(/if \(!next && !locked\) void stay\(\)/);
  });
});

/** The body as the sheet mounts it, inside the drawer's own context. */
const body = (props: Partial<React.ComponentProps<typeof PhoneInUseBody>> = {}) =>
  renderToStaticMarkup(
    <DrawerPrimitive.Root open>
      <PhoneInUseBody
        confirming={false}
        ending={false}
        error={null}
        onAskToEnd={() => undefined}
        onKeep={() => undefined}
        onEnd={() => undefined}
        {...props}
      />
    </DrawerPrimitive.Root>,
  );

describe('the phone in use', () => {
  it('shows the phone at work, says what is happening and offers this computer instead', () => {
    const html = body();
    expect(html).toContain('data-phone-view="inUse"');
    expect(html).toContain('data-phone-in-use=""');
    expect(html).toContain(text('handoff.capture.inUse.title'));
    expect(html).toContain(text('handoff.capture.inUse.description')!.replace("'", '&#x27;'));
    expect(html).toContain(text('handoff.capture.inUse.takeBack'));
    // No QR code, code or link while the phone has it.
    expect(html).not.toContain('<svg data-qr');
    expect(html).not.toContain(text('handoff.capture.end.title'));
  });

  it('moves only transform and opacity, and holds still with reduced motion', () => {
    const html = renderToStaticMarkup(<PhoneInUseAnimation />);
    expect(html).toContain('aria-hidden="true"');
    expect(html.match(/animate-phone-ripple/g)).toHaveLength(3);
    expect(html).toContain('motion-reduce:animate-phone-glow');
    expect(html.match(/motion-reduce:hidden/g)).toHaveLength(2);
    const config = readFileSync(join(src, '..', 'tailwind.config.ts'), 'utf8');
    const frames = config.slice(config.indexOf('"phone-ripple": {'), config.indexOf('"phone-glow": {', config.indexOf('"phone-ripple": {')));
    expect(frames).toMatch(/transform/);
    expect(frames).not.toMatch(/width|height|top|left/);
    expect(config).toMatch(/"phone-ripple": "phone-ripple 2\.4s/);
  });
});

describe('stopping on the phone', () => {
  it('asks first, with the safe choice first and the ending one in the error colour', () => {
    const html = body({ confirming: true });
    expect(html).toContain('data-phone-view="confirm"');
    expect(html).toContain(text('handoff.capture.end.title'));
    expect(html).toContain(text('handoff.capture.end.description'));
    expect(html.indexOf('data-phone-action="keep"')).toBeLessThan(html.indexOf('data-phone-action="end"'));
    expect(html).toMatch(/class="[^"]*text-destructive[^"]*" data-phone-action="end"/);
    expect(html).toContain(text('handoff.capture.end.confirm'));
    expect(html).toContain(text('handoff.capture.end.cancel'));
  });

  it('spins while ending and lets nothing else be pressed', () => {
    const html = body({ confirming: true, ending: true });
    expect(html).toMatch(/data-phone-action="keep"[^>]*disabled/);
    expect(html).toMatch(/data-phone-action="end"[^>]*disabled/);
    expect(html).toContain('animate-spin');
    expect(html).toContain(text('handoff.capture.end.ending'));
  });

  it('says why it failed and offers to try again', () => {
    const html = body({ confirming: true, error: 'We could not reach the server.' });
    expect(html).toContain('role="alert"');
    expect(html).toContain('We could not reach the server.');
    expect(html).toMatch(/data-phone-action="end"[^>]*>[^<]*Try again/);
  });

  it('ends the phone session through the handoff release', async () => {
    const release = vi.fn().mockResolvedValue(true);
    expect(await endPhoneSession(release, defaultText)).toEqual({ ended: true });
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('keeps the sheet with a reason when the release could not be asked', async () => {
    const outcome = await endPhoneSession(async () => false, defaultText);
    expect(outcome).toEqual({ ended: false, error: defaultText('handoff.leave.unresolved') });
  });

  it('keeps the sheet with the reason when the server refuses (the phone did paid work)', async () => {
    const refused = new VerificationApiError('in use', 409, 'handoff_session_in_use');
    const outcome = await endPhoneSession(async () => { throw refused; }, defaultText);
    expect(outcome).toEqual({ ended: false, error: defaultText('handoff.leave.inUse.phone') });
  });

  it('says so under the offer and closes the sheet once ended, back on the step', () => {
    const sheet = read('components/PhoneCaptureSheet.tsx');
    expect(sheet).toMatch(/if \(outcome\.ended\) \{\s*onEnded\?\.\(\);\s*closeSheet\(\);/);
    const offer = read('components/PhoneCaptureOffer.tsx');
    expect(offer).toMatch(/onEnded=\{\(\) => setEnded\(true\)\}/);
    expect(offer).toContain("t('handoff.capture.ended.note')");
    expect(offer).toContain('role="status"');
  });
});

describe('the phone, once the computer took it back', () => {
  it('reads it on its own session', () => {
    expect(phoneSessionEnded({ continuedOnComputer: true })).toBe(true);
    expect(phoneSessionEnded({})).toBe(false);
    expect(phoneSessionEnded(null)).toBe(false);
    expect(PHONE_END_POLL_MS).toBeLessThanOrEqual(5000);
  });

  it('shows "Continued on your computer" in place of the flow, whatever it was doing', () => {
    for (const leaving of [false, true]) expect(handBackScreen(leaving, 'ended')).toBe('ended');
    expect(HAND_BACK_SCREEN_TITLES.ended).toBe('handoff.capture.ended.title');
    expect(text('handoff.capture.ended.title')).toBe('Continued on your computer');
    expect(text('handoff.capture.ended.description')).toBe(
      'This verification was moved back to your computer. You can close this page.',
    );
  });

  it('ends on a refused hand-back too, and polls only on a capture phone until it is over', () => {
    const phone = read('hosted/PhoneHandBack.tsx');
    expect(phone).toContain("code === 'handoff_session_ended' ? 'ended'");
    expect(phone).toMatch(/if \(!handBack \|\| !sessionId \|\| over\) return undefined;/);
    expect(phone).toContain('api.getHandoffSession(sessionId)');
    expect(phone).toContain("document.addEventListener('visibilitychange'");
  });

  it('never shows the flow under the end screen', () => {
    const inner = read('hosted/HostedFlowInner.tsx');
    expect(inner).toContain('open={state.isOpen && !handBack.screen}');
  });
});

describe('the new texts', () => {
  const KEYS = [
    'handoff.capture.inUse.title',
    'handoff.capture.inUse.description',
    'handoff.capture.inUse.takeBack',
    'handoff.capture.end.title',
    'handoff.capture.end.description',
    'handoff.capture.end.confirm',
    'handoff.capture.end.cancel',
    'handoff.capture.end.ending',
    'handoff.capture.ended.note',
    'handoff.capture.ended.title',
    'handoff.capture.ended.description',
  ];

  it.each(KEYS)('%s exists and has no em dash', (key) => {
    const value = text(key);
    expect(value).toBeTruthy();
    expect(value).not.toContain('—');
  });
});
