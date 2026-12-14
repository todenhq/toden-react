'use client';

import React from 'react';
import { Mail, Smartphone } from '../components/icons';
import { stagger } from '../components/SheetParts';
import { ContactHeroRow } from './ContactParts';

// ---------------------------------------------------------------------------
// The first half of the contact step, laid out as the code screen is (user,
// 2026-12-13, as React Native): the phone or the envelope in the hero beside
// "Confirm your phone number" / "Confirm your email" and what the code is for,
// then the field (Sandbox and Development keep the field's Test data control)
// and, when the number's country is offered more than one channel, the "Send
// the code by" row. The step draws the main button and the footer line.
// ---------------------------------------------------------------------------

export function ContactEntryPanel({
  isEmail,
  title,
  intro,
  notice = null,
  children,
}: {
  isEmail: boolean;
  title: string;
  intro: string;
  /** Under the hero: the recovery note, when a submission refused this channel's proof. */
  notice?: React.ReactNode;
  /** The field, then the "Send the code by" row. */
  children: React.ReactNode;
}) {
  const Icon = isEmail ? Mail : Smartphone;
  return (
    <div className="flex flex-col gap-6">
      <ContactHeroRow glyph={<Icon aria-hidden />} title={title} line={intro} />
      {notice}
      <div className={`space-y-6 ${stagger(2).className}`} style={stagger(2).style}>
        {children}
      </div>
    </div>
  );
}
