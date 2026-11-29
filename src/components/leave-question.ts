'use client';

import { createContext } from 'react';

/**
 * The modal's "Leave verification?" is up, or was answered with Leave and the
 * modal is closing (components/VerificationModal). The liveness step stops
 * everything timed while it is (liveness/question-pause.ts), and the document
 * camera holds its auto-capture, so someone who stops to answer does not come
 * back to a timed-out check or a photo taken under the question, and a Leave
 * records no failed attempt.
 */
export const LeaveQuestionOpenContext = createContext(false);
