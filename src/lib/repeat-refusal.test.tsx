import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { VerificationApiError } from '../services/api';
import { mapToVerificationError } from './errors';
import { verificationReducer, initialVerificationState } from '../context/VerificationContext';
import { classifySessionStartFailure, sessionEndAction } from './session-cancelled';
import { repeatRefusalFrom, type RepeatRefusal } from './repeat-refusal';
import { SessionRepeatScreen } from '../components/SessionRepeatScreen';

// A workflow that refuses repeats answers the session start and /verify with
// 409 { error: 'already_verified' | 'verification_pending', message,
// verificationId, status }. The flow ends on its own screen instead of walking
// the applicant through captures the server will refuse.

const SERVER = "You're already verified. There's nothing more to do.";
const repeatError = (code = 'already_verified', message: string = SERVER, verificationId: string | null = 'ver_1') =>
  new VerificationApiError(message, 409, code, {
    error: code,
    message,
    status: code === 'already_verified' ? 'approved' : 'processing',
    ...(verificationId ? { verificationId } : {}),
  });

describe('reading the refusal', () => {
  it('recognises both codes and keeps the sentence and the existing verification', () => {
    expect(repeatRefusalFrom(repeatError())).toEqual({ code: 'already_verified', message: SERVER, verificationId: 'ver_1' });
    expect(repeatRefusalFrom(repeatError('verification_pending', 'Still checking.'))).toEqual({
      code: 'verification_pending', message: 'Still checking.', verificationId: 'ver_1',
    });
  });

  it('never keeps the bare code as a sentence, and tolerates a body without an id', () => {
    expect(repeatRefusalFrom(repeatError('already_verified', 'already_verified'))?.message).toBeNull();
    expect(repeatRefusalFrom(repeatError('already_verified', SERVER, null))?.verificationId).toBeNull();
  });

  it('ignores every other error', () => {
    expect(repeatRefusalFrom(new VerificationApiError('x', 409, 'session_cancelled'))).toBeNull();
    expect(repeatRefusalFrom(new VerificationApiError('x', 409, 'session_unavailable'))).toBeNull();
    expect(repeatRefusalFrom(new TypeError('Failed to fetch'))).toBeNull();
    expect(repeatRefusalFrom(null)).toBeNull();
  });
});

describe('where the flow learns it', () => {
  it('stops the flow at the session start, which otherwise carries on past a failure', () => {
    expect(classifySessionStartFailure(repeatError())).toEqual({
      kind: 'repeat', repeat: { code: 'already_verified', message: SERVER, verificationId: 'ver_1' },
    });
    expect(classifySessionStartFailure(new VerificationApiError('x', 500, 'internal'))).toEqual({ kind: 'ignore' });
  });

  it('ends the flow from the submission with the matching action', () => {
    expect(sessionEndAction(repeatError('verification_pending', 'Still checking.'))).toEqual({
      type: 'SET_SESSION_REPEAT',
      payload: { code: 'verification_pending', message: 'Still checking.', verificationId: 'ver_1' },
    });
  });

  it('maps to its own error code carrying the existing verification, never a retry', () => {
    const mapped = mapToVerificationError(repeatError(), 'verify');
    expect(mapped.code).toBe('already_verified');
    expect(mapped.message).toBe(SERVER);
    expect(mapped.details).toEqual({ verificationId: 'ver_1' });
  });
});

describe('the flow state', () => {
  const repeat: RepeatRefusal = { code: 'already_verified', message: null, verificationId: 'ver_1' };

  it('records the refusal, and the first end wins', () => {
    const refused = verificationReducer(initialVerificationState, { type: 'SET_SESSION_REPEAT', payload: repeat });
    expect(refused.sessionRepeat).toEqual(repeat);
    const thenCancelled = verificationReducer(refused, { type: 'SET_SESSION_CANCELLED', payload: { message: null } });
    expect(thenCancelled.sessionCancelled).toBeNull();
    const declinedFirst = verificationReducer(initialVerificationState, {
      type: 'SET_SESSION_DECLINED', payload: { message: null, reasonCode: null, channel: null },
    });
    expect(verificationReducer(declinedFirst, { type: 'SET_SESSION_REPEAT', payload: repeat }).sessionRepeat).toBeNull();
  });
});

describe('the screen', () => {
  const render = (repeat: RepeatRefusal, onClose?: () => void) =>
    renderToStaticMarkup(createElement(SessionRepeatScreen, { repeat, onClose }));

  it('says the person is already verified, with one Close button', () => {
    const html = render({ code: 'already_verified', message: null, verificationId: 'ver_1' }, vi.fn());
    expect(html).toContain('already verified');
    expect(html).toContain('already completed this verification');
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain('role="status"');
  });

  it('says the details are still being checked, shows where the check is, and keeps its own words', () => {
    const html = render({ code: 'verification_pending', message: 'Hang tight.', verificationId: null });
    expect(html).toContain('still checking your details');
    expect(html).toContain('no need to start again');
    expect(html).toContain('Details received');
    expect(html).toContain('Being checked');
    expect(html).not.toContain('Hang tight.');
    expect(html).not.toContain('<button');
  });

  it('has no em dashes', () => {
    for (const code of ['already_verified', 'verification_pending'] as const) {
      expect(render({ code, message: null, verificationId: null })).not.toContain('—');
    }
  });
});

