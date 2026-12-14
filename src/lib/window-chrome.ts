'use client';

import { createContext, useContext } from 'react';

/**
 * What the verification window's own header shows, for a view drawn over the
 * window that has a top row of its own (the capture step's "Use your phone
 * instead", components/PhoneCaptureSheet.tsx): it offers the same controls.
 * Provided by VerificationModal; outside it the theme toggle shows.
 */
export interface WindowChrome {
  showThemeToggle: boolean;
}

export const WindowChromeContext = createContext<WindowChrome>({ showThemeToggle: true });

export function useWindowChrome(): WindowChrome {
  return useContext(WindowChromeContext);
}
