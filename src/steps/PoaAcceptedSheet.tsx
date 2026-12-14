'use client';

import React, { useState } from 'react';
import { Calendar, Check } from '../components/icons';
import { Drawer, DrawerContent, SheetHeader, useSheetClose } from '../components/ui/drawer';
import { useText } from '../i18n';
import { acceptedSubtypes, poaKindDays, poaPeriodLabel, poaSubtypeKey } from '../lib/poa-subtypes';
import { cn } from '../lib/utils';
import type { PoaDocumentType, ProofOfAddressConfig } from '../types/config';
import { POA_TYPE_ICONS } from './PoaAcceptedDocuments';
import { SheetCard, SheetTile } from '../components/SheetParts';

/**
 * Every document the workflow accepts, kind by kind, with how recent each kind
 * must be. The house drawer (components/ui/drawer.tsx), as the key-person
 * sheet uses it: from the bottom on a phone, dragged down to dismiss; a side
 * sheet from the right on a wider screen, where the documents sit in two
 * columns. Decided once per open, matching the modal's own breakpoint.
 */
export function PoaAcceptedSheet({
  kinds,
  selected,
  poa,
  labelFor,
  otherLabel,
  onClose,
}: {
  kinds: PoaDocumentType[];
  /** The kind picked on the step, marked in the list. */
  selected: PoaDocumentType;
  poa: ProofOfAddressConfig | undefined;
  labelFor: (kind: PoaDocumentType) => string;
  otherLabel: string | null;
  onClose: () => void;
}) {
  const t = useText();
  const sheet = useSheetClose(onClose);
  const [direction] = useState<'bottom' | 'right'>(() =>
    typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches ? 'right' : 'bottom',
  );

  return (
    <Drawer direction={direction} {...sheet.rootProps}>
      <DrawerContent direction={direction} className={direction === 'bottom' ? 'max-h-[85%]' : undefined}>
        {/* One soft grouped card (the chip intro's language, 2026-12-02, as
            the mobile SDKs): each kind's glyph in a round tinted tile, its
            period as a tinted chip and its documents ticked below; the kind
            picked on the step is tinted. */}
        <div data-sheet-body="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6 pt-1">
          <SheetHeader
            direction={direction}
            title={t('proofOfAddress.accepted.title')}
            description={t('proofOfAddress.accepted.description')}
            onClose={sheet.close}
            closeLabel={t('proofOfAddress.accepted.close')}
          />
          <SheetCard as="ul">
            {kinds.map((kind) => {
              const chosen = kind === selected;
              const documents =
                kind === 'other' && otherLabel
                  ? [otherLabel]
                  : acceptedSubtypes(kind, poa?.documentSubtypes).map((s) => t(poaSubtypeKey(s)));
              const period = poaPeriodLabel(poaKindDays(poa, kind), t);
              return (
                <li
                  key={kind}
                  aria-labelledby={`poa-accepted-${kind}`}
                  className={cn('flex items-start gap-4 p-4', chosen && 'bg-primary/[0.08]')}
                >
                  <SheetTile icon={POA_TYPE_ICONS[kind]} />
                  <div className="min-w-0 flex-1 pt-0.5">
                    <h3 id={`poa-accepted-${kind}`} className="text-base font-semibold text-foreground">
                      {labelFor(kind)}
                    </h3>
                    <span className="mt-1.5 inline-flex items-center gap-[5px] rounded-full bg-primary/10 px-2 py-[3px] text-xs font-semibold leading-4 text-primary">
                      <Calendar className="h-3 w-3" aria-hidden />
                      {period}
                    </span>
                    <ul className="mt-2.5 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
                      {documents.map((document) => (
                        <li key={document} className="flex items-start gap-2 text-sm text-foreground">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                          <span className="min-w-0">{document}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </li>
              );
            })}
          </SheetCard>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
