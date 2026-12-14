import { createContext, useContext } from 'react';
import type { PhoneCaptureHandBack } from '../services/api';

/**
 * Set by a hosted flow running on a capture phone (its session's snapshot
 * carries `handBack`, lib/phone-capture.ts). Null everywhere else.
 */
export const PhoneCaptureRunContext = createContext<PhoneCaptureHandBack | null>(null);

/** The steps this flow takes for a computer, when it is a capture phone's. */
export function usePhoneCaptureRun(): PhoneCaptureHandBack | null {
  return useContext(PhoneCaptureRunContext);
}
