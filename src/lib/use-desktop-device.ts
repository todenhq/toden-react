import { useEffect, useState } from 'react';
import { isDesktopDevice } from './device';

/**
 * A desktop or laptop (lib/device.ts), known only after mount: the server
 * render, and the first paint, assume a phone.
 */
export function useDesktopDevice(): boolean {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => { setDesktop(isDesktopDevice()); }, []);
  return desktop;
}
