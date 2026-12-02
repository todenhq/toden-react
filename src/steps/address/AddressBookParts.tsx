'use client';

import React, { createContext, useContext } from 'react';
import { BookUser, MapPin, MapPinCheck, type AppIconComponent } from '../../components/icons';
import { SheetCard, SheetHero, SheetNote, SheetRadio, SheetRow } from '../../components/SheetParts';
import { Drawer, DrawerContent, DrawerTitle, useSheetClose } from '../../components/ui/drawer';
import { useDesktopPointer } from '../../lib/use-desktop-pointer';
import { AddressBookDialog, AddressBookDialogTitle } from './AddressBookDialog';
import { savedAddressLine, type SavedAddress } from '../../lib/address-book';
import { useText } from '../../i18n';

/** Whether the open sheet is the desktop dialog, for its title and buttons. */
const DialogShape = createContext(false);

/**
 * The sheet the saved address offer and the save question sit in: a bottom
 * drawer on a phone, a small dialog centred inside the SDK window on a desktop
 * (AddressBookDialog), where a drawer pinned to the foot of the page ran past
 * the window and covered the flow. Swipe, the backdrop and Escape close either.
 */
export function AddressBookSheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const desktop = useDesktopPointer();
  // A drag or an outside tap slides the sheet away before the parent removes it.
  const sheet = useSheetClose(onClose);
  if (desktop) {
    return (
      <DialogShape.Provider value>
        <AddressBookDialog onClose={onClose}>{children}</AddressBookDialog>
      </DialogShape.Provider>
    );
  }
  return (
    <Drawer direction="bottom" {...sheet.rootProps}>
      <DrawerContent aria-describedby={undefined} className="max-h-[85vh]">
        <div className="overflow-y-auto px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">{children}</div>
      </DrawerContent>
    </Drawer>
  );
}

/**
 * A sheet's buttons, main action first. Stacked full width for a thumb; on a
 * desktop side by side, the main action on the right where a mouse expects it.
 */
export function SheetActions({ children }: { children: React.ReactNode }) {
  const dialog = useContext(DialogShape);
  return <div className={dialog ? 'flex flex-row-reverse gap-3 [&>*]:flex-1' : 'space-y-2'}>{children}</div>;
}

/**
 * A sheet's opening, drawn as the chip intro's is (components/SheetParts;
 * 2026-12-02, as the mobile SDKs): the hero in its soft rings, then the title
 * and its line, left-aligned.
 */
export function SheetHeading({
  icon,
  title,
  description,
}: {
  icon: AppIconComponent;
  title: string;
  description: string;
}) {
  const Title = useContext(DialogShape) ? AddressBookDialogTitle : DrawerTitle;
  return (
    <div>
      <SheetHero icon={icon} />
      <Title className="mt-4 font-heading text-2xl font-semibold text-foreground">{title}</Title>
      <p className="mt-1 text-base text-muted-foreground">{description}</p>
    </div>
  );
}

export { SheetNote };

export const BookIcon = BookUser;
export const EnterIcon = MapPin;

/**
 * The saved addresses as a single-choice list: the chip intro's soft grouped
 * card, a round tinted tile leading each row, a hairline between rows and the
 * radio at the row's end.
 */
export function SavedAddressList({
  addresses,
  selected,
  onSelect,
}: {
  addresses: SavedAddress[];
  selected: string | null;
  onSelect: (entryId: string) => void;
}) {
  const t = useText();
  return (
    <SheetCard role="radiogroup" label={t('address.book.pick.title')}>
      {addresses.map((a) => {
        const on = a.entryId === selected;
        return (
          <SheetRow
            key={a.entryId}
            role="radio"
            selected={on}
            onClick={() => onSelect(a.entryId)}
            icon={MapPin}
            title={<span className="line-clamp-2">{savedAddressLine(a) || a.countryCode || ''}</span>}
            caption={
              a.presenceStatus === 'verified' ? (
                <span className="inline-flex items-center gap-1 text-[var(--verification-success,#0DA211)]">
                  <MapPinCheck className="h-3.5 w-3.5" aria-hidden />
                  {t('address.book.presence.verified')}
                </span>
              ) : null
            }
            trailing={<SheetRadio on={on} />}
          />
        );
      })}
    </SheetCard>
  );
}

/** The saved address already picked (returning to this step). */
export function ChosenAddress({ label, area }: { label: string | null; area: string | null }) {
  const t = useText();
  return (
    <div className="rounded-2xl border border-primary/20 bg-primary/[0.06] px-4 py-4">
      <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary">
        <BookUser className="h-3 w-3" aria-hidden />
        {t('address.book.chosen.badge')}
      </span>
      <p className="mt-2 text-base font-semibold leading-snug">{savedAddressLine({ label, area })}</p>
    </div>
  );
}
