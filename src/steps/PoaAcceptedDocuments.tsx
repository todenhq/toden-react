'use client';

import React from 'react';
import { Calendar, FileText, House, Landmark, Stamp, Zap, type AppIconComponent } from '../components/icons';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { useText } from '../i18n';
import { cn } from '../lib/utils';
import { SheetCard, SheetRadio, SheetTile } from '../components/SheetParts';
import { poaKindDays, poaKindSummary, poaPeriodLabel } from '../lib/poa-subtypes';
import type { PoaDocumentType, ProofOfAddressConfig } from '../types/config';

/**
 * One icon per document kind, under the SAME names the RN `Icon` map and
 * Flutter's `LucideIcons` carry, so the three SDKs pick the same icon for the
 * same kind. Web draws them from Hugeicons (the dashboard's set); the mobile
 * SDKs still draw Lucide's, so a kind reads consistently within each platform
 * and the list stays in lockstep by MEANING rather than by glyph.
 */
export const POA_TYPE_ICONS: Record<PoaDocumentType, AppIconComponent> = {
  utility_bill: Zap,
  bank_statement: Landmark,
  tenancy_agreement: House,
  government_document: Stamp,
  other: FileText,
};

/**
 * The document kind: one row per kind with its documents in a short phrase
 * and how recent it must be. The applicant picks the KIND; which document
 * within it they uploaded (a water bill, a lease) the server's reader
 * recognises (user decision 2026-11-07). One kind is picked because one
 * document is uploaded: a radio group. Locked once a file is attached, so the
 * kind cannot drift from the document already uploaded.
 *
 * Drawn as the chip intro's grouped card (2026-12-02, as the mobile SDKs):
 * one soft card, a round tinted tile leading each row with the kind's glyph,
 * a hairline between rows, the radio at the row's end and the chosen row
 * lightly tinted. How recent a kind must be rides on its name's own line, a
 * small calendar and the period in the brand's colour with no fill, so the
 * rows keep their height; it wraps under a long name rather than squeezing it.
 *
 * The org's own name for the 'other' kind stands alone, without the generic
 * documents under it: "Council tax letter" is not an insurance policy.
 */
export function PoaAcceptedDocuments({
  kinds,
  value,
  onChange,
  disabled,
  poa,
  labelFor,
  otherLabel,
}: {
  kinds: PoaDocumentType[];
  value: PoaDocumentType;
  onChange: (kind: PoaDocumentType) => void;
  disabled?: boolean;
  poa: ProofOfAddressConfig | undefined;
  labelFor: (kind: PoaDocumentType) => string;
  otherLabel: string | null;
}) {
  const t = useText();
  const language = useVerificationConfig().language;
  return (
    // No visible heading: the kinds' names say what the choice is.
    <SheetCard role="radiogroup" label={t('proofOfAddress.documentType')}>
      {kinds.map((kind) => {
        const checked = kind === value;
        const summary =
          kind === 'other' && otherLabel ? null : poaKindSummary(kind, poa?.documentSubtypes, t, language);
        const period = poaPeriodLabel(poaKindDays(poa, kind), t);
        return (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={[labelFor(kind), summary, period].filter(Boolean).join(', ')}
            disabled={disabled}
            onClick={() => onChange(kind)}
            className={cn(
              'flex w-full items-center gap-4 p-4 text-left transition-colors duration-150 motion-reduce:transition-none',
              'focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-not-allowed',
              checked ? 'bg-primary/[0.08]' : 'hover:bg-primary/[0.05] disabled:opacity-50',
            )}
          >
            <SheetTile icon={POA_TYPE_ICONS[kind]} />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-base font-semibold text-foreground">{labelFor(kind)}</span>
                <span className="flex items-center gap-1 text-xs font-semibold leading-4 tabular-nums text-primary">
                  <Calendar className="h-3 w-3" aria-hidden />
                  {period}
                </span>
              </span>
              {summary && <span className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">{summary}</span>}
            </span>
            <SheetRadio on={checked} />
          </button>
        );
      })}
    </SheetCard>
  );
}
