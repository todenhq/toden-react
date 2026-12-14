import { describe, expect, it } from 'vitest';
import { handBackFor, isHandBackStep, phoneCaptureDescriptionKey, phoneCaptureOffered, phoneHandsBack } from './phone-capture';
import { HANDOFF_TEXTS } from '../i18n/groups/handoff';
import { mayAskToReturnHandoff } from './handoff-return';
import { handBackScreen } from '../hosted/PhoneHandBack';

const offer = {
  desktop: true,
  deviceHandoff: undefined as boolean | undefined,
  previewMode: false,
  onCapturePhone: false,
  sessionId: 'ses_root' as string | null,
};

describe('what the computer asks the phone to do', () => {
  it('has the phone take the ID document and give the flow back', () => {
    expect(handBackFor('document-capture')).toEqual({ steps: ['document-capture'], after: 'return' });
  });

  it('has the phone take the selfie and finish, since its recording stays on the phone', () => {
    expect(handBackFor('liveness')).toEqual({ steps: ['liveness'], after: 'finish' });
  });

  it.each(['proof-of-address', 'business-documents', 'supporting-documents'] as const)(
    'has the phone take the %s step and give the flow back, as the ID',
    (step) => {
      expect(handBackFor(step)).toEqual({ steps: [step], after: 'return' });
      expect(phoneHandsBack(handBackFor(step), step, true)).toBe(false);
      expect(phoneHandsBack(handBackFor(step), 'submitted', true)).toBe(true);
    },
  );

  it.each(['document-capture', 'liveness', 'proof-of-address', 'business-documents', 'supporting-documents'] as const)(
    'says what the phone does at %s in a text of its own',
    (step) => {
      const key = phoneCaptureDescriptionKey(step);
      expect(HANDOFF_TEXTS.entries.some((entry) => entry.key === key)).toBe(true);
    },
  );

  it.each(['consent', 'id-type', 'questionnaire', 'address-collection', 'submitted'])('offers nothing at %s', (step) => {
    expect(handBackFor(step)).toBeNull();
  });
});

describe('when the computer offers "Use your phone instead"', () => {
  it('offers it on a desktop with handoff on and an attempt to bind to', () => {
    expect(phoneCaptureOffered(offer)).toBe(true);
    expect(phoneCaptureOffered({ ...offer, deviceHandoff: true })).toBe(true);
  });

  it.each([
    ['on a phone or tablet', { desktop: false }],
    ['when the workflow switched handoff off', { deviceHandoff: false }],
    ['in the builder preview', { previewMode: true }],
    ['on a capture phone itself', { onCapturePhone: true }],
    ['before the attempt has started', { sessionId: null }],
  ])('never offers it %s', (_label, over) => {
    expect(phoneCaptureOffered({ ...offer, ...over })).toBe(false);
  });
});

describe('when the phone gives the flow back', () => {
  const documentReturn = { steps: ['document-capture' as const], after: 'return' as const };

  it('gives it back once it leaves the steps it was asked to take', () => {
    expect(phoneHandsBack(documentReturn, 'liveness', true)).toBe(true);
    expect(phoneHandsBack(documentReturn, 'submitted', true)).toBe(true);
  });

  it('keeps the flow while on its steps, and before it has reached them', () => {
    expect(phoneHandsBack(documentReturn, 'document-capture', true)).toBe(false);
    // The flow opens on its first screen and restores to the saved step a moment later.
    expect(phoneHandsBack(documentReturn, 'consent', false)).toBe(false);
  });

  it('never gives back a phone that finishes the verification, or any other phone', () => {
    expect(phoneHandsBack({ steps: ['liveness'], after: 'finish' }, 'submitted', true)).toBe(false);
    expect(phoneHandsBack(null, 'submitted', true)).toBe(false);
  });

  it('knows its own steps', () => {
    expect(isHandBackStep(documentReturn, 'document-capture')).toBe(true);
    expect(isHandBackStep(documentReturn, 'liveness')).toBe(false);
    expect(isHandBackStep(null, 'document-capture')).toBe(false);
  });
});

describe('what the phone shows in place of the next step', () => {
  it('sends, then says to go back to the computer', () => {
    expect(handBackScreen(true, 'idle')).toBe('sending');
    expect(handBackScreen(true, 'sending')).toBe('sending');
    expect(handBackScreen(true, 'done')).toBe('done');
    expect(handBackScreen(true, 'failed')).toBe('failed');
  });

  it('shows the flow while it is not leaving, and when the verification stays on the phone', () => {
    expect(handBackScreen(false, 'idle')).toBeNull();
    expect(handBackScreen(true, 'kept')).toBeNull();
  });
});

describe('a returned phone', () => {
  it('has nothing left for the computer to ask back', () => {
    expect(mayAskToReturnHandoff('ses_phone', 'returned')).toBe(false);
  });
});
