'use client';

import React, { useEffect, useRef, useState } from 'react';
import { FileText, FlaskConical, Loader2 } from './icons';
import { Button } from './ui/button';
import { WindowDialog } from './WindowDialog';
import { SheetCard, SheetIntro, SheetRow } from './SheetParts';
import { useText } from '../i18n';
import { cn } from '../lib/utils';
import { useSampleDocuments } from '../hooks/useSampleDocuments';
import {
  backSampleFor, loadSampleImage, rememberSampleImage, samplesForInput, type SampleDocument, type SampleInput,
} from '../lib/sample-documents';

/** A picked sample, ready to stand in for a capture. */
export interface PickedSample {
  sample: SampleDocument;
  /** Its image as a data URL, already remembered as this sample. */
  image: string;
}

export interface SampleDocumentActionProps {
  input: SampleInput;
  /**
   * Called with the picked sample, and for an ID card's front the matching
   * back as the second entry when `withBack` is set.
   */
  onPick: (picked: PickedSample[]) => void;
  withBack?: boolean;
  disabled?: boolean;
  /** Over the camera's dark surface. */
  onDark?: boolean;
  className?: string;
}

/** Loads one sample's image and remembers it as that sample. */
async function pickedOf(sample: SampleDocument, signal: AbortSignal): Promise<PickedSample> {
  const image = await loadSampleImage(sample, signal);
  rememberSampleImage(image, sample.id);
  return { sample, image };
}

/**
 * "Use a sample document", beside a document input, in Sandbox only (the
 * server's list is empty anywhere else, so this renders nothing). One sample
 * for the input is used at once; more open a small picker. A secondary action:
 * the capture stays the screen's main one.
 */
export function SampleDocumentAction({ input, onPick, withBack = false, disabled, onDark, className }: SampleDocumentActionProps) {
  const t = useText();
  const samples = useSampleDocuments();
  const fitting = samplesForInput(samples, input);
  const [open, setOpen] = useState(false);
  // The sample being loaded, for its row's spinner; null when none is.
  const [picking, setPicking] = useState<string | null>(null);
  const loading = picking !== null;
  const [failed, setFailed] = useState(false);
  // The pick in flight: closing the picker cancels it, so the button never
  // waits on a load nobody is waiting for (user, 2026-12-11).
  const pick = useRef<AbortController | null>(null);
  useEffect(() => () => pick.current?.abort(), []);
  if (fitting.length === 0) return null;

  const use = async (sample: SampleDocument) => {
    pick.current?.abort();
    const controller = new AbortController();
    pick.current = controller;
    setPicking(sample.id);
    setFailed(false);
    try {
      const back = withBack ? backSampleFor(samples, sample) : null;
      const picked = await Promise.all([sample, ...(back ? [back] : [])].map((s) => pickedOf(s, controller.signal)));
      if (controller.signal.aborted) return;
      setOpen(false);
      onPick(picked);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (pick.current === controller) {
        pick.current = null;
        setPicking(null);
      }
    }
  };

  const close = (next: boolean) => {
    setOpen(next);
    if (next) return;
    pick.current?.abort();
    pick.current = null;
    setPicking(null);
  };

  const start = () => (fitting.length === 1 ? void use(fitting[0]) : setOpen(true));

  return (
    <div className={cn('space-y-1.5', className)}>
      <Button
        type="button"
        variant="ghost"
        className={cn('h-11 w-full gap-2 text-sm', onDark ? 'text-white hover:bg-white/10 hover:text-white' : 'text-primary')}
        onClick={start}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FlaskConical className="h-4 w-4" aria-hidden />}
        {t('uploadDocument.sample.use')}
      </Button>
      {failed && !open ? (
        <p role="alert" className={cn('text-center text-xs', onDark ? 'text-white/85' : 'text-destructive')}>
          {t('uploadDocument.sample.failed')}
        </p>
      ) : null}
      <WindowDialog open={open} onOpenChange={close}>
        <div className="space-y-5">
          <SheetIntro icon={FlaskConical} title={t('uploadDocument.sample.pickerTitle')} description={t('uploadDocument.sample.pickerBody')} />
          <SheetCard role="list">
            {fitting.map((sample) => (
              <SheetRow
                key={sample.id}
                leading={<SampleThumb sample={sample} />}
                title={sample.label}
                trailing={picking === sample.id ? <Loader2 className="h-5 w-5 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden /> : null}
                onClick={() => void use(sample)}
                disabled={loading}
              />
            ))}
          </SheetCard>
          {failed ? (
            <p role="alert" className="text-sm text-destructive">
              {t('uploadDocument.sample.failed')}
            </p>
          ) : null}
          <Button type="button" variant="outline" className="w-full" onClick={() => close(false)}>
            {t('common.cancel')}
          </Button>
        </div>
      </WindowDialog>
    </div>
  );
}

/** A sample's thumbnail; a plain document glyph if its image cannot load. */
function SampleThumb({ sample }: { sample: SampleDocument }) {
  const [broken, setBroken] = useState(false);
  const box = 'flex h-14 w-14 shrink-0 items-center justify-center rounded-md border border-border bg-white';
  if (broken) {
    return (
      <span className={box} aria-hidden>
        <FileText className="h-6 w-6 text-muted-foreground" />
      </span>
    );
  }
  return (
    <img
      src={sample.imageUrl}
      alt=""
      width={56}
      height={Math.round((56 * sample.height) / sample.width)}
      onError={() => setBroken(true)}
      className={cn(box, 'object-contain')}
    />
  );
}
