'use client';

import React, { useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Check, MessageSquare } from './icons';
import { WhatsAppIcon } from './WhatsAppIcon';
import { WindowDialog } from './WindowDialog';
import { Drawer, DrawerContent } from './ui/drawer';
import { SheetCard, SheetCloseButton, SheetHero, SheetRow } from './SheetParts';
import { ContactChangeButton } from '../steps/ContactParts';
import { channelName } from './ContactChannelPicker';
import { useDesktopPointer } from '../lib/use-desktop-pointer';
import type { PhoneOtpChannel } from '../lib/contact-channels';
import { useText } from '../i18n';

// ─── "Send the code by" ─────────────────────────────────────────────────────
//
// The phone step's channel, under the number (user decision 2026-12-13): one
// row of the code screen's grouped card (user, 2026-12-13, as React Native):
// the channel's tile, "Send the code by" over the channel's name and its line,
// and a ghost Change. Change opens the house bottom sheet (a
// sheet of the SDK window on a desktop) listing only the channels Core serves
// for the number, the chosen one tinted and ticked; a pick closes it and focus
// returns to the row. Shown only when there is more than one channel. The main
// button below says what a press sends (lib/whatsapp-optin.ts). Mirrors the
// React Native SDK's screens/ContactSendByRow.tsx and Flutter's
// screens/contact_send_by.dart.

const HINT: Record<PhoneOtpChannel, string> = {
  whatsapp: 'contact.channel.whatsappHint',
  sms: 'contact.channel.smsHint',
};

/** A channel's glyph: the WhatsApp mark or a message bubble, in the tint's colour. */
function ChannelGlyph({ channel, className }: { channel: PhoneOtpChannel; className?: string }) {
  return channel === 'whatsapp' ? <WhatsAppIcon className={className} /> : <MessageSquare className={className} aria-hidden />;
}

/** The round tinted tile leading the row and each sheet row: 40px, the glyph 20px. */
function ChannelTile({ channel }: { channel: PhoneOtpChannel }) {
  return (
    <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/[0.14] text-primary">
      <ChannelGlyph channel={channel} className="h-5 w-5" />
    </span>
  );
}

/** The row and its sheet. Nothing when the number has one channel. */
export function ContactSendBy({
  offered,
  picked,
  onPick,
  disabled,
}: {
  /** The channels Core serves for the number, WhatsApp first (phoneChannelsFor). */
  offered: PhoneOtpChannel[];
  picked: PhoneOtpChannel;
  onPick: (channel: PhoneOtpChannel) => void;
  disabled?: boolean;
}) {
  const t = useText();
  const [open, setOpen] = useState(false);
  if (offered.length < 2) return null;
  const name = channelName(picked, t);
  return (
    <>
      <SheetCard>
        <SheetRow
          leading={<ChannelTile channel={picked} />}
          stage={t('contact.sendBy.label')}
          title={name}
          caption={t(HINT[picked])}
          trailing={(
            <ContactChangeButton
              id="contact-send-by"
              label={t('contact.sendBy.change')}
              name={t('contact.sendBy.rowName', { channel: name })}
              haspopup
              disabled={disabled}
              onClick={() => setOpen(true)}
            />
          )}
        />
      </SheetCard>
      <SendBySheet
        open={open}
        offered={offered}
        picked={picked}
        onClose={() => setOpen(false)}
        onPick={(channel) => {
          setOpen(false);
          onPick(channel);
        }}
      />
    </>
  );
}

/** The channels in one soft grouped card, as a radio group. Escape, the close and a drag down close it. */
function SendBySheet({
  open,
  offered,
  picked,
  onClose,
  onPick,
}: {
  open: boolean;
  offered: PhoneOtpChannel[];
  picked: PhoneOtpChannel;
  onClose: () => void;
  onPick: (channel: PhoneOtpChannel) => void;
}) {
  const t = useText();
  const desktop = useDesktopPointer();
  const title = t('contact.sendBy.label');
  const list = (
    <SheetCard role="radiogroup" label={title}>
      {offered.map((channel) => {
        const on = channel === picked;
        return (
          <SheetRow
            key={channel}
            leading={<ChannelTile channel={channel} />}
            title={channelName(channel, t)}
            caption={t(HINT[channel])}
            role="radio"
            selected={on}
            trailing={on ? <Check className="h-5 w-5 shrink-0 text-primary" aria-hidden /> : null}
            onClick={() => onPick(channel)}
          />
        );
      })}
    </SheetCard>
  );
  const header = <SendBySheetHeader title={title} onClose={onClose} />;

  if (desktop) {
    return (
      <WindowDialog open={open} onOpenChange={(next) => !next && onClose()}>
        {header}
        {list}
      </WindowDialog>
    );
  }
  return (
    <Drawer open={open} direction="bottom" shouldScaleBackground={false} onOpenChange={(next) => !next && onClose()}>
      <DrawerContent direction="bottom" className="max-h-[85%] sm:mx-auto sm:max-w-md">
        <div data-sheet-body="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6 pt-1">
          {header}
          {list}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** The house opening: the message glyph in its two soft rings with the close beside it, the title and its line. */
function SendBySheetHeader({ title, onClose }: { title: string; onClose: () => void }) {
  const t = useText();
  return (
    <div className="mb-5">
      <div className="flex items-start justify-between gap-4">
        <SheetHero icon={MessageSquare} />
        <SheetCloseButton onClick={onClose} />
      </div>
      <DialogPrimitive.Title className="mt-4 font-heading text-2xl font-semibold text-foreground">{title}</DialogPrimitive.Title>
      <DialogPrimitive.Description className="mt-1 text-base text-muted-foreground">
        {t('contact.sendBy.sheetBody')}
      </DialogPrimitive.Description>
    </div>
  );
}
