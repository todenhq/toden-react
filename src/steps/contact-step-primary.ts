import type { EnginePrimary } from '../lib/contact-engine-types';
import { CONTACT_PRIMARY_LABEL, contactPrimaryAction } from './contact-code-state';

// ─── The contact step's main button ─────────────────────────────────────────
//
// What it does, whether it can be used now, and its label. Legacy mode keeps
// 4.5.0's rule (Send, Verify code, or Send a new code for a used-up code); the
// engine's view decides in engine mode. "Verify code" waits only for a send or
// check in flight: a code typed while a resend is out is checked at once
// (round 3, decision 3). Every send stays refused while a resend is in flight
// or waiting on its retry (review M5-SEC-01), and a used-up code's "Send a new
// code" runs the resend, so it waits for the resend control to be ready.

export type ContactStepPrimary = 'continue' | 'send' | 'verify' | 'sendNew' | 'resendNew';

export interface ContactStepPrimaryInput {
  alreadyVerified: boolean;
  /** Engine mode with a challenge on screen. */
  engaged: boolean;
  enginePrimary: EnginePrimary;
  codeSent: boolean;
  /** Legacy mode's used-up flag. */
  usedUp: boolean;
  /** A send or check of the step is in flight. */
  busy: boolean;
  /** A resend is in flight or waiting on its automatic retry. */
  resending: boolean;
  typedLength: number;
  canSend: boolean;
  resendReady: boolean;
  /** A send limit's known wait for this number is running (steps/useSendWait.ts): sends wait. */
  sendHeld?: boolean;
}

export function contactStepPrimary(input: ContactStepPrimaryInput) {
  const primary: ContactStepPrimary = input.alreadyVerified
    ? 'continue'
    : input.engaged
      ? input.enginePrimary
      : contactPrimaryAction({ verified: false, codeSent: input.codeSent, usedUp: input.usedUp });
  const sendIdle = !input.busy && !input.resending && !input.sendHeld;
  const canSubmit = primary === 'continue'
    || (primary === 'verify' && !input.busy && input.typedLength >= 4)
    || (primary === 'send' && sendIdle && input.canSend)
    || (primary === 'resendNew' && sendIdle && input.resendReady)
    || (primary === 'sendNew' && sendIdle);
  return {
    primary,
    canSubmit,
    label: CONTACT_PRIMARY_LABEL[primary === 'resendNew' ? 'sendNew' : primary],
    /** A `resendNew` primary waiting for the cooldown stays focusable (5.4). */
    waiting: primary === 'resendNew' && !canSubmit,
  };
}
