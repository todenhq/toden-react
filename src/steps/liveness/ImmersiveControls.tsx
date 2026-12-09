'use client';

import React from 'react';
import { BackButton, CloseButton } from '../../components/viewfinder/ImmersiveControls';
import { useBackAvailable } from '../../components/opening-step';
import { useImmersiveClose } from '../../components/immersive-capture';
import { useText } from '../../i18n';
import { SIDE_MARGIN, TOP_BAR_HEIGHT, TOP_BAR_OFFSET, safeTop } from '../../lib/immersive-layout';

// Back and close for the full-screen camera, which has no header to hold them.
// The document camera's own buttons (components/viewfinder/ImmersiveControls;
// 2026-12-02, as the mobile SDKs): 44px circles of its dark glass with white
// glyphs, the same margin from the edges, so the two cameras have one set of
// controls. They were solid discs in the flow's colours.

export function ImmersiveControls({ onBack }: { onBack: () => void }) {
  const backAvailable = useBackAvailable();
  const close = useImmersiveClose();
  const t = useText();
  return (
    <div
      className="pointer-events-none absolute inset-x-0 z-10"
      style={{ top: safeTop(TOP_BAR_OFFSET), height: TOP_BAR_HEIGHT }}
    >
      {backAvailable ? <BackButton onClick={onBack} label={t('common.back')} className="absolute top-0" style={{ insetInlineStart: SIDE_MARGIN }} /> : null}
      {close ? <CloseButton onClick={close} className="absolute top-0" style={{ insetInlineEnd: SIDE_MARGIN }} /> : null}
    </div>
  );
}
