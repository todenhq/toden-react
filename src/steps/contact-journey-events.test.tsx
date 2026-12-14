// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { codeSent, ok, refused, renderPhoneStep, type PhoneStep } from '../__tests__/contact-flow-harness';
import { getStepLog, recordStep, resetStepLog } from '../lib/step-log';

// The drop-off events the contact step records (4.5.0): a code asked for again
// is `code_resent`, a wrong or used-up code is `code_invalid`. The phone code
// engine moved the step's calls into useContactChallenge and useContactEngine,
// so these pin that both modes still record them, the engine's resend included.

let step: PhoneStep | null = null;
const render = () => (step = renderPhoneStep());
beforeEach(() => {
  resetStepLog();
  recordStep('phone-verification');
});
afterEach(() => step?.unmount());

const codes = () => (getStepLog()?.events ?? []).map((e) => `${e.code}:${e.detail}`);
const wrongCode = (attemptsRemaining: number) => refused(400, { error: 'invalid_code', attemptsRemaining });

describe('the contact step records what got in the way', () => {
  it('flag-off Core: the Resend link is code_resent, a wrong code code_invalid', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ legacy: true }), codeSent({ challengeId: 'c2', legacy: true }));
    s.script('/contact/check', wrongCode(2));
    await s.sendCode();
    expect(codes()).toEqual([]);
    await s.click(s.button(/^Resend code$/));
    await s.advance(3000);
    await s.type('000001');
    expect(codes()).toEqual(['code_resent:phone', 'code_invalid:phone']);
  });

  it('engine mode: a resend Core accepted is code_resent; a refused one is not', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ resendAt: '2026-11-17T10:00:00.000Z' }));
    s.script(
      '/contact/resend',
      refused(429, { error: 'resend_too_soon' }),
      codeSent({ challengeId: 'c1', resendAt: '2026-11-17T10:00:00.000Z' }),
    );
    await s.sendCode();
    await s.click(s.button(/^Resend code$/));
    expect(codes()).toEqual([]);
    await s.advance(60_000);
    await s.click(s.button(/^Resend code$/));
    expect(s.paths().filter((p) => p === '/contact/resend')).toHaveLength(2);
    expect(codes()).toEqual(['code_resent:phone']);
  });

  it('engine mode: a used-up code is code_invalid', async () => {
    const s = render();
    s.script('/contact/send', codeSent());
    s.script('/contact/check', wrongCode(0));
    await s.sendCode();
    await s.type('000001');
    expect(codes()).toEqual(['code_invalid:phone']);
  });

  it('engine mode: a resend that never reached Core is network_error, as a legacy one is', async () => {
    const s = render();
    s.script('/contact/send', codeSent({ resendAt: '2026-11-17T10:00:00.000Z' }));
    s.script('/contact/resend', 'network');
    await s.sendCode();
    await s.click(s.button(/^Resend code$/));
    expect(codes()).toEqual(['network_error:other']);
  });

  it('a right code records nothing', async () => {
    const s = render();
    s.script('/contact/send', codeSent());
    s.script('/contact/check', ok({ verified: true, token: 'proof' }));
    await s.sendCode();
    await s.type('000000');
    expect(codes()).toEqual([]);
  });
});
