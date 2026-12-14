'use client';

import React, { useEffect, useRef, useState } from 'react';
import { parsePhoneNumberFromString } from 'libphonenumber-js/min';
import { CircleCheck, Loader2, Mail, Smartphone } from '../components/icons';
import { ErrorNotice } from '../components/ErrorNotice';
import { StepHeader } from '../components/StepHeader';
import { Button } from '../components/ui/button';
import { channelName } from '../components/ContactChannelPicker';
import { ContactSendBy } from '../components/ContactSendBy';
import { WhatsAppIcon } from '../components/WhatsAppIcon';
import type { PhoneOtpChannel } from '../lib/contact-channels';
import {
  SEND_CODE_ON_WHATSAPP, initialPhoneChannel, phoneChannelChoice, phoneChannelsFor, whatsappNotice,
} from '../lib/whatsapp-optin';
import { useText } from '../i18n';
import { ContactDestinationField } from './ContactDestinationField';
import { ContactCodePanel } from './ContactCodePanel';
import { ContactEntryPanel } from './ContactEntryPanel';
import { useBranding } from '../hooks/useBranding';
import { ContactPrimaryButton } from './ContactPrimaryButton';
import { useVerificationContext } from '../context/VerificationContext';
import { useVerificationConfig } from '../context/VerificationConfigContext';
import { stepBeforeContact } from '../lib/contact-steps';
import { isScopedBusiness } from '../lib/scope';
import { businessKey } from '../i18n/business-variants';
import { defaultCountry } from '../lib/country-default';
import { useContactChallenge } from './useContactChallenge';
import { contactDescriptionKey } from './contact-step-copy';
import { ContactVerified } from './ContactVerified';
import {
  codeHintKey, enterCodeKey, entryIntroKey, entryTitleKey, formatDestination, privacyCompany,
  privateCaption, sentByKey, takesOwnWords, testModeCode,
} from '../lib/contact-code-screen';

// Contact-verification OTP step (email or phone — one component, two mounts): enter → send →
// code entry → verified → continue. The proof token is submitted with /verify. Sending and
// checking live in useContactChallenge; with Core's phone code engine on, the code panel
// also shows how delivery stands and the resend wait.

export function ContactVerificationStep({ channel }: { channel: 'email' | 'phone' }) {
  const { state, dispatch } = useVerificationContext();
  const config = useVerificationConfig();
  const t = useText();
  const isEmail = channel === 'email';
  // A scoped business workflow confirms the company's contact details.
  const scopedBusiness = isScopedBusiness(config);
  const stepConfig = isEmail ? config.emailVerification : config.phoneVerification;
  const required = stepConfig?.required !== false;
  // Letters as well as digits, when the org turned it on in the builder.
  const alphanumeric = stepConfig?.alphanumericCode === true;

  // Email: the typed address is the destination. Phone: the PhoneNumberInput
  // emits the E.164 value + validity; we send that. Both open on what the
  // organisation passed when it started the session (`userData.email`,
  // `userData.phone`, 2026-11-30), which the person can still change.
  const [email, setEmail] = useState((isEmail ? state.contact.emailAddress ?? config.userData?.email : '') ?? '');
  const [phone, setPhone] = useState<{ e164: string; isValid: boolean }>(() =>
    seededPhone(state.contact.phoneNumber ?? config.userData?.phone),
  );
  const destination = isEmail ? email.trim() : phone.e164;
  // In the builder preview, Send is always enabled so the org can reach (and
  // preview) the code-entry screen — with its two input styles + the configured
  // number of slots — in one click, without typing a real destination.
  const canSend = config.previewMode || (isEmail ? /.+@.+\..+/.test(destination) : phone.isValid);

  // The org chooses what's ON OFFER (per country when the workflow says so); the person
  // receiving the code chooses between them under "Send the code by" (only they know whether
  // they have WhatsApp). WhatsApp is the default when Core serves it, and a press of "Send code
  // on WhatsApp" is the opt-in (lib/whatsapp-optin.ts). One offered channel: no row.
  const phoneConfig = config.phoneVerification;
  // The phone field's dial code, reported as it opens and on every change.
  const [country, setCountry] = useState<string | null>(null);
  const offeredChannels: PhoneOtpChannel[] = isEmail ? [] : phoneChannelsFor(phoneConfig, country);
  const notice = isEmail ? null : whatsappNotice(phoneConfig, country);
  const startVia: PhoneOtpChannel = isEmail ? 'sms' : initialPhoneChannel(phoneConfig, country);
  const [via, setVia] = useState<PhoneOtpChannel>(startVia);

  const flow = useContactChallenge({ channel, destination, via, setVia, canSend, notice });
  const { challengeId, alreadyVerified, recovery, busy, engine, engaged } = flow;
  // The channel Core says carried the code (`deliveryChannel`); the one picked until it says.
  const shownChannel = flow.deliveredBy;
  const choice = isEmail ? null : phoneChannelChoice(phoneConfig, notice, via, shownChannel, country);
  // After Core texted the code by itself, only Resend: another channel would send a second code.
  const smsFallback = engaged && engine.view.smsFallback;
  // "Text me instead" is a resend by SMS: only while Core still allows another code.
  const offeredOther = choice?.otherChannel ?? null;
  const textInsteadClosed = engaged && offeredOther === 'sms' && !engine.view.textInsteadOpen;
  const otherChannel = smsFallback || textInsteadClosed ? null : offeredOther;
  // The WhatsApp choice stands in for the picker and the Send button until a code is out.
  // A code on screen, unless the engine needed a fresh one while WhatsApp was the channel:
  // the choice shows again, since only a press gives the opt-in (useContactChallenge).
  const codeOut = challengeId !== null && !flow.rechoose;
  const choosing = !!choice?.showsChoice && !!notice && !codeOut && !alreadyVerified;
  // A new country with other channels starts again on its own default, until a code is out.
  const channelsKey = `${offeredChannels.join(',')}|${startVia}`;
  const lastChannelsKey = useRef(channelsKey);
  useEffect(() => {
    if (lastChannelsKey.current === channelsKey) return;
    lastChannelsKey.current = channelsKey;
    if (!codeOut) setVia(startVia);
  }, [channelsKey, startVia, codeOut]);
  // Enter in the number field sends nothing while choosing: only a press of the button sends.
  const onSubmit = (e: React.FormEvent) => (choosing ? e.preventDefault() : flow.onPrimary(e));
  const sendDisabled = busy || !canSend || engine.resending || flow.sendWait.held;

  // The workflow's own words for what the code is for, or where it went, win over the screens'
  // fixed lines: the entry screen's under its title, the code screen's where-to-look.
  const descriptionKey = contactDescriptionKey({ channel, codeOut, alphanumeric, offered: offeredChannels, scopedBusiness });
  const ownWords = takesOwnWords(config.texts, descriptionKey);
  const describe = () => t(descriptionKey, { codeLength: flow.codeLength, destination, channel: channelName(shownChannel, t) });
  // A business flow keeps its business line on the entry screen.
  const entryIntro = ownWords || scopedBusiness ? describe() : t(entryIntroKey(channel, offeredChannels));
  const codeHint = ownWords ? describe() : t(codeHintKey(channel, shownChannel));
  const company = privacyCompany(useBranding().companyName);
  const privacy = privateCaption(company);
  const changeDestination = () => {
    flow.editDestination();
    // The field again, with what was typed: focus goes to it once it is back.
    requestAnimationFrame(() => document.getElementById('contact-destination')?.focus());
  };
  const testCode = testModeCode(config.serverConfig?.environment, config.previewMode, flow.codeLength);
  const recoveryNote = recovery && !alreadyVerified ? (
    <div className="rounded-xl bg-secondary/15 p-4 text-sm">{t(`contact.${channel}.recovery`)}</div>
  ) : null;
  const errorNotice = flow.error ? (
    <ErrorNotice>
      {flow.sendWait.liveText ? (
        // The words count down; screen readers hear them once, as first shown.
        <>
          <span aria-hidden="true">{flow.sendWait.liveText}</span>
          <span className="sr-only">{flow.error}</span>
        </>
      ) : flow.error}
    </ErrorNotice>
  ) : null;
  const panelShown = !alreadyVerified;

  const Icon = isEmail ? Mail : Smartphone;
  return (
    <div className="space-y-6 animate-slide-up">
      <StepHeader
        // Back into the previous contact step or consent; none while
        // recovering from a refused submission, which returns to the end.
        onBack={recovery ? undefined : () => dispatch({ type: 'SET_STEP', payload: stepBeforeContact(config, channel) })}
        title={t(businessKey(isEmail ? 'contact.email.title' : 'contact.phone.title', scopedBusiness))}
        // Engine mode: the last place focus can go when the resend control leaves (M5R2-07).
        headingRef={engaged ? engine.headingRef : undefined}
        // The entry and code screens say it beside their hero; the header keeps only the title.
        description={panelShown ? undefined : describe()}
      />

      {/* A form, so Enter in the email or phone field (or the code field)
          does what the main button says: send, verify or send a new code. */}
      <form className="space-y-6" noValidate onSubmit={onSubmit}>
        {alreadyVerified && flow.justVerified ? (
          <ContactVerified label={t(isEmail ? 'contact.codeScreen.verifiedEmail' : 'contact.codeScreen.verifiedPhone')} />
        ) : alreadyVerified ? (
          <div className="flex items-center gap-3 rounded-xl bg-primary/5 p-4">
            <CircleCheck className="h-5 w-5 shrink-0 text-primary" />
            <p className="text-sm font-medium">
              {t('contact.verified', {
                destination: isEmail ? state.contact.emailAddress : state.contact.phoneNumber,
              })}
            </p>
          </div>
        ) : !codeOut ? (
          <ContactEntryPanel
            isEmail={isEmail}
            title={t(entryTitleKey(channel, scopedBusiness))}
            intro={entryIntro}
            notice={recoveryNote}
          >
            <ContactDestinationField
              isEmail={isEmail}
              email={email}
              onEmailChange={setEmail}
              onPhoneChange={setPhone}
              phoneValue={phone.e164 || undefined}
              // The APPLICANT's own number, so where they are beats which
              // register this flow checks. An org-configured default still wins:
              // that is a decision somebody made about their own customers.
              geoCountry={config.serverConfig?.geoCountry}
              defaultCountry={defaultCountry(
                config.phoneVerification?.defaultCountry,
                config.serverConfig?.geoCountry,
                config.country,
              )}
              disabled={busy}
              scopedBusiness={scopedBusiness}
              countries={config.phoneVerification?.countries}
              onCountryChange={setCountry}
            />
            {choosing && <ContactSendBy offered={offeredChannels} picked={via} onPick={setVia} disabled={busy} />}
          </ContactEntryPanel>
        ) : (
          <ContactCodePanel
            code={flow.code}
            onChange={flow.setCode}
            onComplete={(c) => flow.check(c)}
            codeLength={flow.codeLength}
            style={stepConfig?.inputStyle ?? 'segmented'}
            alphanumeric={alphanumeric}
            expiresAt={flow.expiresAt}
            onResend={(to) => (to ? flow.switchChannel(to) : void flow.send())}
            otherChannel={otherChannel}
            disabled={busy}
            usedUp={flow.locked}
            engine={engaged ? engine : undefined}
            codeAreaRef={engine.codeAreaRef}
            title={t(enterCodeKey(alphanumeric), { codeLength: flow.codeLength })}
            hint={codeHint}
            route={isEmail ? 'email' : shownChannel}
            testCode={testCode}
            tone={flow.codeTone}
            shakeKey={flow.wrongCount}
            notice={recoveryNote}
            alert={errorNotice}
            card={{
              destination: formatDestination(channel, destination),
              sentBy: t(sentByKey(channel, shownChannel)),
              change: {
                label: t('contact.codeScreen.change'),
                name: t(isEmail ? 'contact.codeScreen.changeEmail' : 'contact.codeScreen.changePhone'),
                disabled: busy,
                onClick: changeDestination,
              },
              privacy: t(privacy.key, privacy.company ? { company: privacy.company } : undefined),
            }}
          />
        )}

        {/* The code screen draws its alert under the pills, by the cells. */}
        {codeOut && !alreadyVerified ? null : errorNotice}

        <div className="space-y-3">
          {choosing && notice ? (
            // Says what a press sends. "Send code on WhatsApp" is Core's notice text, never
            // translated, and its press is the opt-in; with SMS chosen it is the ordinary Send code.
            <Button id="contact-send-code" type="button" className="w-full" disabled={sendDisabled} onClick={() => void flow.send(via)}>
              {busy ? (
                <Loader2 className="me-2 h-4 w-4 animate-spin" />
              ) : via === 'whatsapp' ? (
                <WhatsAppIcon className="me-2 h-4 w-4" />
              ) : null}
              {via === 'whatsapp' ? SEND_CODE_ON_WHATSAPP : t('contact.sendCode')}
            </Button>
          ) : flow.justVerified ? null : flow.primary === 'continue' ? (
            <Button type="submit" className="w-full">
              {t(flow.primaryLabel)}
            </Button>
          ) : (
            <ContactPrimaryButton
              label={t(flow.primaryLabel)}
              busy={busy}
              canSubmit={flow.canSubmit}
              waiting={flow.primaryWaiting}
              buttonRef={engine.primaryRef}
            />
          )}
          {!required && !alreadyVerified && (
            <button
              type="button"
              className="mx-auto block w-fit text-sm text-muted-foreground hover:text-foreground"
              onClick={flow.advance}
            >
              {t('contact.skip')}
            </button>
          )}
        </div>
      </form>

      <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="h-3 w-3" />
        {t(businessKey(`contact.${channel}.footer`, scopedBusiness))}
      </p>
    </div>
  );
}

/** PURE. A phone number the step opens on, with whether it can be sent to as it stands. */
export function seededPhone(value: string | null | undefined): { e164: string; isValid: boolean } {
  const parsed = value ? parsePhoneNumberFromString(value) : undefined;
  return parsed ? { e164: parsed.number, isValid: parsed.isValid() } : { e164: '', isValid: false };
}

