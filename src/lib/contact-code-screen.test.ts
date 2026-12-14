import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  VERIFIED_BEAT_MS, cascadeDelays, codeHintKey, customisedText, enterCodeKey, entryIntroKey, entryTitleKey,
  formatDestination, privacyCompany, privateCaption, sentByKey, takesOwnWords, testModeCode,
} from './contact-code-screen';

// The code screen's helpful lines and its animation rules (user request
// 2026-12-13). The same rules as the React Native and Flutter SDKs.

describe('the code screen lines', () => {
  it('says how the code went by the channel Core named, where to look, and the title with its kind', () => {
    expect(sentByKey('phone', 'whatsapp')).toBe('contact.codeScreen.sentOnWhatsapp');
    expect(sentByKey('phone', 'sms')).toBe('contact.codeScreen.sentBySms');
    expect(sentByKey('email', 'whatsapp')).toBe('contact.codeScreen.sentByEmail');
    expect([codeHintKey('phone', 'whatsapp'), codeHintKey('phone', 'sms'), codeHintKey('email', 'sms')]).toEqual([
      'contact.codeScreen.hintWhatsapp', 'contact.codeScreen.hintSms', 'contact.codeScreen.hintEmail',
    ]);
    expect([enterCodeKey(false), enterCodeKey(true)]).toEqual(['contact.codeScreen.enterCode', 'contact.codeScreen.enterCodeAlphanumeric']);
  });

  it('names the organisation in the privacy row when known, never Toden twice', () => {
    expect(privateCaption(privacyCompany(' Acme Bank '))).toEqual({ key: 'contact.codeScreen.privateCompany', company: 'Acme Bank' });
    expect(privateCaption(privacyCompany('Toden'))).toEqual({ key: 'contact.codeScreen.privateNoCompany' });
    expect(privateCaption(privacyCompany(undefined))).toEqual({ key: 'contact.codeScreen.privateNoCompany' });
  });

  it("titles the entry screens, and names only the channels on offer in the phone line", () => {
    expect([entryTitleKey('phone', false), entryTitleKey('email', true)]).toEqual([
      'contact.entry.phoneTitle', 'contact.entry.emailTitle.business',
    ]);
    expect(entryIntroKey('phone', ['whatsapp', 'sms'])).toBe('contact.entry.phoneIntroBoth');
    expect(entryIntroKey('phone', ['whatsapp'])).toBe('contact.entry.phoneIntroWhatsapp');
    expect(entryIntroKey('phone', ['sms'])).toBe('contact.entry.phoneIntroSms');
    expect(entryIntroKey('email', [])).toBe('contact.entry.emailIntro');
  });

  it('shows a number as the phone field does, and an address as typed', () => {
    expect(formatDestination('phone', '+2348059958323')).toBe('+234 805 995 8323');
    expect(formatDestination('phone', 'not a number')).toBe('not a number');
    expect(formatDestination('email', 'name@example.com')).toBe('name@example.com');
  });

  it("names Core's test code (zeros of the code's length) only in Sandbox and Development, never in the preview", () => {
    expect(testModeCode('SANDBOX', false, 6)).toBe('000000');
    expect(testModeCode('DEVELOPMENT', undefined, 4)).toBe('0000');
    expect(testModeCode('PRODUCTION', false, 6)).toBeNull();
    expect(testModeCode(undefined, false, 6)).toBeNull();
    expect(testModeCode('SANDBOX', true, 6)).toBeNull();
  });

  it("keeps a workflow's own words for the old subtitle", () => {
    expect(customisedText({ fr: { 'contact.phone.codeSent': 'Code envoyé' } }, 'contact.phone.codeSent')).toBe(true);
    expect(customisedText({ en: { 'contact.phone.codeSent': '  ' } }, 'contact.phone.codeSent')).toBe(false);
    expect(customisedText(undefined, 'contact.phone.codeSent')).toBe(false);
  });

  it('shows own words only for a key a workflow may reword, a business variant through its base', () => {
    expect(takesOwnWords({ en: { 'contact.email.intro': 'Mine' } }, 'contact.email.intro')).toBe(true);
    expect(takesOwnWords({ en: { 'contact.email.intro': 'Mine' } }, 'contact.email.intro.business')).toBe(true);
    expect(takesOwnWords({ en: { 'contact.phone.intro': 'Mine' } }, 'contact.phone.intro')).toBe(false);
    expect(takesOwnWords({ en: { 'contact.phone.codeSent': 'Mine' } }, 'contact.phone.codeSent')).toBe(false);
  });
});

describe('the cells', () => {
  it('pops a typed character at once and cascades a pasted code left to right, 35ms apart', () => {
    expect(cascadeDelays('12', '123', 6)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(cascadeDelays('', '123456', 6)).toEqual([0, 35, 70, 105, 140, 175]);
    expect(cascadeDelays('12', '129876', 6)).toEqual([0, 0, 0, 35, 70, 105]);
    expect(cascadeDelays('123456', '', 6)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('shows the verified check for a beat of 700ms', () => {
    expect(VERIFIED_BEAT_MS).toBe(700);
  });

  it('turns every cell animation and the check drawing off under reduced motion, leaving the final state', () => {
    const css = readFileSync(join(new URL('..', import.meta.url).pathname, 'globals.css'), 'utf8');
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce) {\n  .verification-root .animate-pulse-ring'));
    const block = reduced.slice(0, reduced.indexOf('\n}\n'));
    for (const cls of ['.otp-char-in', '.otp-char-out', '.otp-shake', '.contact-verified-ring', '.contact-verified-tick']) {
      expect(block).toContain(cls);
    }
    expect(block).toMatch(/contact-verified-tick \{\s*animation: none;\s*stroke-dashoffset: 0;/);
    // Transform and opacity only: nothing around the cells moves.
    for (const name of ['otp-char-in', 'otp-char-out', 'otp-shake']) {
      const frames = css.slice(css.indexOf(`@keyframes ${name} {`), css.indexOf('}\n}', css.indexOf(`@keyframes ${name} {`)));
      expect(frames).not.toMatch(/width|height|margin|top|left/);
    }
  });
});
