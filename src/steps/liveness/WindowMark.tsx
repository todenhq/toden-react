'use client';

import type { Size } from '../../lib/liveness-cutout';
import {
  WINDOW_MARK,
  WINDOW_MARK_EDGE,
  WINDOW_MARK_LIGHT,
  WINDOW_MARK_SOLID,
  windowMarkPlacement,
} from '../../lib/window-mark';
import { useVerificationConfig } from '../../context/VerificationConfigContext';
import { effectiveTrustAttribution, needsProcessorDisclosure } from '../../lib/trust-attribution';

/**
 * The Toden mark as glass over the face (lib/window-mark.ts). Drawn inside the
 * window's own clipped box, which cuts it off at the window's edge.
 */
export function WindowMark({ window }: { window: Size }) {
  // Not on a white-label flow, whose attribution is the organisation's own
  // (user, 2026-12-02): the same rule that puts their logo, never Toden's
  // mark, on the consent screen (ConsentEmblem).
  const config = useVerificationConfig();
  const whiteLabel = needsProcessorDisclosure(
    effectiveTrustAttribution(config.serverConfig?.branding?.trustAttribution, config.previewTrustAttribution, config.previewMode),
  );
  const { x, y, size } = windowMarkPlacement(window);
  if (whiteLabel) return null;
  const { bar } = WINDOW_MARK;
  // The edge stays one px wide whatever the scale.
  const edge = 100 / size;
  return (
    <svg
      className="pointer-events-none absolute inset-0"
      width={window.width}
      height={window.height}
      viewBox={`0 0 ${window.width} ${window.height}`}
      overflow="visible"
      aria-hidden="true"
      data-testid="liveness-window-mark"
    >
      <g transform={`translate(${x} ${y}) scale(${size / 100})`} stroke={WINDOW_MARK_EDGE} strokeWidth={edge}>
        <rect x={bar.x} y={bar.y} width={bar.width} height={bar.height} rx={bar.radius} fill={WINDOW_MARK_SOLID} />
        <path d={WINDOW_MARK.left} fill={WINDOW_MARK_SOLID} />
        <path d={WINDOW_MARK.right} fill={WINDOW_MARK_LIGHT} />
      </g>
    </svg>
  );
}
