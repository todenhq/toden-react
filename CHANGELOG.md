# Changelog

## 4.10.0 (2026-12-21)

No breaking changes and no public API changes: upgrade with `npm install @toden/react@4.10.0`. No new runtime dependencies. Deploy Toden Core before this release: it reads the device fingerprint the session start now carries.

- **Added: the device fingerprint goes with the session start.** With Device Intelligence on, `/session/start` now carries the quick fingerprint (the install id, the clock's time zone, the screen, the languages), so a session declined before it submits (the liveness limit, a used-up code) still gets a device report. The attestation and the integrity checks still go only with the submission. Nothing is sent when Device Intelligence is off.
- **Fixed: refusing the camera no longer opens upload on a scan-only workflow.** The document step offered "Upload" on its camera-denied screen whatever the workflow said, so refusing the camera was a way round a workflow that turned document upload off. Upload now shows there only when the workflow allows it; otherwise the person can allow the camera and try again, or carry on on a phone.
- **Fixed: the flash no longer waits for the camera without limit.** Before the first colour the SDK asks the browser to hold the camera's exposure and white balance, and it waited for the answer with no limit. It now waits at most 0.6 seconds, then flashes with the camera on automatic, and a lock that lands later is handed back. The React Native and Flutter SDKs had the same wait, and an iPhone that never answered kept the flash from starting.

## 4.9.0 (2026-12-14)

No breaking changes and no public API changes: upgrade with `npm install @toden/react@4.9.0`. No new runtime dependencies. This release brings the phone code engine, WhatsApp as the default channel for phone codes, redesigned phone and email screens, a biometric consent screen, "Use your phone instead" on capture steps, testing aids for Sandbox and Development, clearer capture and upload screens, and a business check that carries on when the register cannot find the company. Two things to check:

- **Paste code is gone from the code field.** Pasting into the field and one-time-code autofill still work. A workflow's own wording for `contact.code.paste` or `contact.code.pasteNone` is no longer shown.
- **The phone step's channel picker is replaced** by a "Send the code by" row with WhatsApp chosen by default when Core serves a WhatsApp sender (see Changed). The main button then reads "Send code on WhatsApp", and its press is the person's WhatsApp opt-in.

**What needs which Core release, and how it degrades.** Everything below needs the Core release that ships with it. Against an older Core:

- **Phone codes without the engine.** The delivery status, the server's resend cooldown and the resend and status calls need Core's phone code engine (`POST /contact/resend`, `GET /contact/challenges/:id`), which is on unless an organisation has been switched off. Without it a send answer carries no `delivery` (and no `resendToken`), and the phone and email steps make the same requests as 4.7.0 (Resend sends through `/contact/send` again) and show the same messages, in the new layout. Two things differ in either mode: a send tapped while another send, check, resend or retry is still under way is now dropped, so a fast double tap no longer sends two codes (4.7.0 sent both); and a check is held back while a send is out.
- **WhatsApp.** The SDK sends the v4 opt-in notices (`whatsapp_otp_toden_v4`, `whatsapp_otp_v4`). A Core without them answers `consent_notice_unknown`; the step then says "We couldn't send your code by WhatsApp. Please get it by text message instead." and moves the row to SMS when SMS is offered. Core lists `whatsapp` in `phoneVerification.channels` (or `countryChannels`) only when it can route it, serves `phoneVerification.whatsappSender` (`toden`, `organisation` or `simulated`), and serves the organisation's name as `branding.companyName` for the refusal messages.
- **Biometric consent.** The screen shows only when Core's consent check says a session must ask. That check is behind a Core switch that is off by default, so most flows show no new screen. An older Core with no check (404) skips the screen and takes the silent frame as before.
- **Sample documents, the Test result, Test data and company types** appear only when Core serves them (`testResultPicker`, the sample list, `GET /sandbox/test-contacts`, the test IDs, `GET /business/company-types`). An older Core offers none of them, and the steps work as in 4.8.0.
- **A company the register cannot find** continues only when Core answers `registerGap`; without it, not found stops the business check as before.
- **"Use your phone instead"** needs the Core release that copies the attempt's progress to the phone and takes it back (`POST /session/:id/hand-back`).
- **Camera names and file details** are extra upload fields, which an older Core ignores.

**Deploy note for Toden:** a browser cannot read Core's `Date` and `Retry-After` headers across origins until Core lists them in its exposed CORS headers, so on the web the resend countdown runs on the device clock, never longer than 30 seconds from Core's answer, and a "too soon" refusal always waits at least 5 seconds.

### Added: phone and email codes

- **Delivery status for phone codes.** When Core reports how a code's delivery is going, a line under the code cells says so when there is something to know (nothing while a code is on its way or sent), with an icon beside the words: "Your code may still arrive. Enter it when it does." ("...on WhatsApp" for a WhatsApp code) or "We could not send the code. Resend the code to try again." When the only way on is the "Send a new code" button (a used-up code), the lines say "send a new code" instead. Screen readers read it once each time it changes, the first status included, and again for each new code even when the words are the same. While a delivery is still pending or unconfirmed, the SDK asks Core again every 3 seconds, at most 10 times for each code (a repeated send that Core answers with the same code does not start the count again; a resend that Core says it is still sending gets 10 of its own, for at most three such answers per code, so never more than 40 for one code, plus at most one more for each of those counts when a request still out was left without an answer, see below; a fourth reads as not confirmed and asks nothing), and stops when the step closes or a new code is sent.
- **A code Core cannot confirm yet is never called failed.** When the delivery status reads `unknown` (Core's grace period after a refused text message fallback, or the SDK has stopped asking), the line says the code may still arrive and the code field stays open. Core's `delivery.reason` is read: `sms_fallback_refused` (a WhatsApp code whose text message fallback was refused for good) shows "We could not send your code by WhatsApp or by text message." with the way on that is on screen. A reason the SDK does not know reads as a plain failure.
- **Resend follows Core's cooldown.** The Resend pill reads "Resend code in 0:25" (the time in bold) until Core allows another code, then "Resend code" again, and "You can resend the code now." is announced once ("You can send a new code now." when the "Send a new code" button is the only control). The countdown leads with your own label for `contact.code.resend` ("Send again in 0:25"), and its accessible name holds the visible label, then "not available yet" ("Send again, not available yet"). The name does not hold the ticking time, deliberately, so a screen reader does not read every second; voice control finds the control by its label, but a strict reading of WCAG 2.5.3 (label in name) wants the whole visible text, so this is an accepted deviation and the control is not claimed to meet it in full. If you rename `contact.code.resend`, the four lines that say "resend" (`contact.delivery.unknown`, `contact.delivery.failed`, `contact.delivery.resendReady` and `contact.error.resendInstead`) keep that word: none of them is a customisable text. When Core says no more codes can be sent, or resending is paused, the pill is replaced by a short note, which screen readers announce once. A resend goes through Core's `POST /contact/resend` with an id for each tap, reused only when Core never answered (no answer within 15 seconds counts as none), so a tap retried after a dropped connection is not sent twice. An unanswered id is kept for the next tap for 60 seconds at most, and not once Core has answered about the code since. If Core answers that resend is not available, the same tap sends a new code the 4.7.0 way, and focus goes to the new code's field. While a resend is under way or the countdown runs, the other-channel pill waits too, so two codes never go out side by side. If the Resend pill goes away while it has keyboard focus, focus moves to the code field, or to the main button when the field is locked, or to the step's title when that button is busy too; a waiting "Send a new code" button is named "Send a new code, not available yet".
- **One timer on the code screen, and no line when all is well.** With the engine on, the code screen shows only the resend countdown; there is no expiry timer, no "Code sent" line and no "Sending your code…". The status line appears only for something the person must know: Core texted the code instead of WhatsApp ("We've sent your code by text message instead.", with an info icon), a code that may still arrive, a code that was not sent, or an expired code. The expiry still applies: when it passes (by Core's clock), the line reads "This code has expired. Send a new one.", Resend is open at once, and a code typed after that gets Core's own answer; with no resend left, the main button sends a new code. Without the engine (the email step, or Core without it), the code's expiry rides in the Resend pill: "Resend code", a thin divider, a small timer and the time left in bold ("4:17"), ticking, with "The code expires in 4:17" as the pill's description for screen readers (its name stays "Resend code"); once it passes, the expired words show there, muted. Resending stays open from the start. A used-up code, which has no Resend pill, keeps the expiry line.
- **A code typed during a resend is checked at once.** The last digit, or "Verify code", checks it while the resend is on its way. The resend's automatic retry waits for that check, at most 15 seconds, and is then dropped (the next tap reuses its id within 60 seconds). A new code the step has to send after a resend (Core switched the engine off, or the code expired) goes out once the check has answered, and not at all if that check verified the code; if the check has not answered within 15 seconds, it is not sent, and "Send a new code" (or Resend) is there to tap. A "too many incorrect attempts" answer about a code that a resend has already replaced no longer locks the field: the step says that code is no longer valid and keeps the field open for the new one.
- **A used-up code is unlocked by a resent code.** With the engine on, "Send a new code" after the last wrong attempt resends the code, and the field opens again once Core reports the new code sent. When no code can be resent, it sends a new one; if Core still holds the earlier code for this number, the step says so and asks to try again in a few minutes.
- **Core's SMS fallback of a WhatsApp code is seen.** Core answers a WhatsApp send `accepted` (WhatsApp took it, not delivered) and texts the code by itself when no delivery report comes in time. The step keeps asking about a WhatsApp code until a status read names SMS (its `deliveryChannel` turns to `sms`, or `delivery.sendCount` grows), backing off: 10 reads over a minute, 3 seconds apart at first and up to 12. Then the line reads "We've sent your code by text message instead.", said once, the other-channel pill goes so only Resend remains, and the asking stops. If nothing changes within the minute it stops quietly. An SMS code is not asked about once accepted.
- **Leaving the step does not stick Resend or stop the asking.** If the step is hidden or remounted while the resend's one automatic retry is waiting, the retry counts as dropped: Resend is available again and the next tap within 60 seconds reuses the same id. If it is hidden while the step is asking Core about a delivery, it carries on asking when it is shown again, if that delivery is still open, within the same limit of requests for that code: at most the cap, plus one call after a return that a leave left without an answer (or after the same code is sent again while a request was out). A request still out when the step was hidden counts towards that limit and its late answer is ignored. If the limit is already used up, the line reads as not confirmed and Resend is offered again as soon as the step is shown. When a send or resend answer ends the session, the step stops asking.
- **Phone codes sent with no session get the engine too.** A phone step with no session (an embed that starts none, or a KYB applicant continuing on a submitted business) gets the same delivery status, "Get it by SMS", Resend and cooldown as a step with one. Core answers the publishable-key send that creates such a code with a `resendToken`. The SDK keeps it in memory beside that code only, never in storage, a log or the step log, and sends it as `resendToken` on `POST /contact/resend` and in the `X-Toden-Challenge-Token` header on `GET /contact/challenges/:id`, never in a URL. Until the first status read names Core's resend time, Resend waits. When Core refuses the token (404 `feature_unavailable`), the status check stops quietly and the next Resend falls back to `/contact/send`, as in 4.7.0. A sessionless send answer without a token behaves exactly as in 4.7.0.
- **Core's own words for numbers it cannot serve and brief outages.** When Core refuses a number because its country or number type is not supported (including 422 `phone_country_not_supported`), or says phone codes are briefly unavailable, the step shows Core's message, trimmed, when it is 1 to 200 characters long once trimmed (otherwise the SDK's own wording). Your own wording for `contact.error.countryNotSupported`, `contact.error.numberTypeNotSupported` or `contact.error.engineUnavailable`, passed in `texts`, still wins. During an outage the code already typed and the code on its way are kept.
- **Clear words when Core will not send a code yet.** A 429 refusal (`send_rate_limited`, or `session_verification_limit`) no longer reads "Too many codes requested. Please wait a while and try again.", which blamed the person for limits they had not hit. The step reads Core's `reason` and, when Core names a wait, `retryAfterSeconds` in the body or the `Retry-After` header (the body wins; a wait over an hour, or one that is not a whole number of seconds, counts as none; a `Retry-After` too long to read is a 60 second wait). With a wait on the phone step: "A code was just sent to this number. You can ask for a new one in 30 seconds." ("2 minutes" from a minute up), counting down live while the main button and "Send a new code" wait; when it reaches zero the alert goes. A screen reader hears the words once. Changing the number lifts the wait. A number's own limit with no wait (`destination_limit`): "This number has had several codes recently. Please wait a few minutes and try again." A limit of this verification (`session_number_limit`, `session_dispatch_limit`, `session_reverification_limit`): "You've reached the number of codes for this verification. Please start again or contact Acme Bank." A limit of the organisation, the network or the day's budget (`org_limit`, `ip_limit`, `range_limit`, `budget_exhausted`, `managed_org_limit`): "We can't send a code right now. Please try again in a few minutes." `limits_unavailable` reads "Something went wrong. Please try again." with no countdown. Any other reason, or none (an older Core): "We can't send a code right now. Please wait a moment and try again." On the email step the words never name a number and there is no countdown. A refused resend uses the same words without a time (Resend alone counts down), and its wait follows Core's when Core names one (else 30 seconds); `budget_exhausted` on a resend hides Resend with the paused note.
- **Calm words when Core cannot send a code.** Core's 402 (`insufficient_credits`, or any 402) shows "We can't send a code right now. Please try again later or contact Acme Bank." instead of the generic error, with no "contact" clause when no organisation name is known. A WhatsApp-only step that Core cannot serve (422 `whatsapp_unavailable`) shows "We can't send codes by WhatsApp right now. Please try again later or contact Acme Bank."; with SMS offered, the step says "WhatsApp isn't available for this number. Please get your code by text message instead." and moves the row to SMS. Core's 400 `consent_notice_retired` or `consent_notice_unknown` shows "We couldn't send your code by WhatsApp. Please get it by text message instead." and moves the row to SMS, or on a WhatsApp-only step "We couldn't send your code by WhatsApp right now. Please try again later or contact Acme Bank." The organisation is the one Core serves (`branding.companyName`), else your `appearance.companyName`, else "the organisation that asked you to verify".
- **Test data on the phone and email steps** (Sandbox and Development). Beside the field, "Test data" opens a sheet of Core's test numbers (for the chosen dial code, asked again when it changes) or test emails, one per delivery outcome. A pick fills the field and closes the sheet; it never sends. Shown only when Core lists test contacts (`GET /sandbox/test-contacts`), and never in the builder preview.
- **Verified.** A right code shows a success-coloured circle whose tick draws itself, over "Number confirmed" or "Email confirmed", announced once. The step moves on by itself after 700 ms. Reduced motion shows the finished check.
- **The phone code texts in every language.** The delivery lines, the resend control, the refusals and the new screens' texts show in the flow's language. "Send code on WhatsApp" stays in English, and the consent evidence keeps `locale: 'en'`: Core holds these notices in English only. New text keys, none of them customisable in the dashboard's text editor: `contact.delivery.*`, `contact.a11y.notAvailableYet`, new `contact.error.*` keys (including `waitSecond`, `waitSeconds`, `waitMinute`, `waitMinutes`, `destinationLimit`, `sessionCodeLimit` and `limitedTryLater`), `contact.sendBy.*`, `contact.entry.*` and `contact.codeScreen.*`. `contact.error.rateLimited` has new words.

### Added: capture and uploads

- **Biometric consent before the first face capture.** When Core says a session must ask, one screen ("Consent to use your face data") shows the consent text over "Agree and continue", with a link to the biometric data policy when Core gives one, before the liveness or selfie step. No silent frame is taken during document capture until the person agrees, or while Core's answer is missing (offline, an error or a timeout); a Core without the check (404) takes it as before. The check is off unless Core switches it on (see above). The text is translated into every language the SDK ships.
- **A passed check says so.** A passed ID or selfie check ends on a green tick that draws itself, holds for 1.6 seconds and reads "Your passport looks good" (the document's own name) with "Your photos are uploaded and checked.", or "Your selfie looks good". A finished screen's success is the same solid tick.
- **Choose which camera scans the document.** "Select camera" opens a camera sheet (a bottom sheet of the verification window on a computer) listing the cameras by name; the choice is remembered for the session. The switch control is a single switch icon.
- **Each camera capture names the camera that took it.** Every live camera capture sends a readable camera name (owners' names, ids, serials and USB codes removed; an Android browser's camera reads as Back camera or Front camera); file picks, signatures and samples send none. The face camera also goes in `integrity.camera`.
- **Each upload sends its file's own details**, read from the original before it is cropped or compressed: a picked image's EXIF (camera, lens, settings, the time it was taken with its offset, and the GPS position and its accuracy when the file holds them), HDR and depth flags, and its type, size, extension and last-modified time, never its name. A PDF sends its file facts. A live camera capture sends its resolution, frame rate and the moment it was taken. Best effort, bounded to 1.5 seconds; a failed read sends nothing and never holds the upload back.
- **An upload that fails says why.** A sheet names the reason (no internet connection, a slow connection, a file too large, a wrong file type, a problem on our side, or a plain failure) and Try again resends the same file. The address entrance photo uses it too. Uploads now time out instead of waiting without end.
- **Every photo camera fills the window.** Proof of address, supporting and company documents and the address photo use the document camera's own controls (back, close, Switch camera, shutter, Upload and torch), with the camera choice remembered. On a computer the document camera fills the verification window, with a bigger frame, the light hint at the top and the camera choice in the bottom corner. "Upload instead" opens the photo picker straight over the camera, whose last frame stays behind it.
- **Instant shutter feedback on document photos.** The frame freezes and says "Got it. You can put the document down." while the photo is saved behind its preview.
- **Uploaded documents look the same everywhere.** Proof of address, supporting and company documents show an uploaded file as a small ticked page beside its name; a photo opens the document viewer (zoom, turn), which covers the whole screen, and a PDF keeps the file view. Supporting and company documents offer "Take a photo" and "Upload a file" tiles. Restored uploads (a resumed session, or a phone handing back) show their real preview.
- **The Ghana Card's capture guide** follows the real card, front and back.
- **A language change during the flow is recorded** on the drop-off journey (for example `en>fr`).

### Added: testing in Sandbox and Development

- **Sample documents.** "Use a sample document" fills a capture step with a sample of exactly the document asked for, and hides when there is none: an ID front brings its own back (three cards and three passports to choose from), and proof of address (by the chosen kind), supporting documents, company documents (filed as the document the sample is) and signatures offer theirs, including while a signature pad is open. It is pinned above "Protected by". A pick shows its spinner on the row, gives up after 15 seconds with an error, and can be cancelled by closing the picker.
- **Test result.** A tester picks the result the verification should come back with (Approved, In review or Declined; Development also offers Real result) in a bottom sheet on the opening step's Continue, and can change it from the flask control in the header, its dot tinted by the pick. It is sent with the submission (and with the company check on a business flow) and shown in the environment banner. Shown only when Core serves `testResultPicker`.
- **Test data beside the ID number.** For number-only IDs, "Test data" opens a sheet of test IDs by outcome; a pick fills the field, and the sheet marks the ID already in the field. With a test ID in the field, the outcome's icon follows the control in its tint.

### Added: business checks

- **A company the register cannot find no longer stops a business check.** When Core lets a not-found company continue (`registerGap`), the applicant types the company's details in, in every country (the fields Core requires are required even where the workflow had them off), and the workflow decides what follows. "Not in the registry? Enter the details yourself." under the search opens the same full form by choice, with a way back to the search. The search reads "Search by business name or registration number".
- **Company type is a picker** wherever the register's country has known types (`GET /business/company-types`), with "Other type" and a text box; with no list, the text box stays.
- **"My state or region isn't listed"** is a last option in the region picker and opens the typed-in form. The region goes with the submission (`business.subdivisionCode`, or `business.regionNotListed`), and where the country has a federal register a note says "Federally incorporated? Choose {name}."
- **A resumed session keeps the business check**, including a company typed in or not found on the register.

### Added: on a computer

- **Use your phone instead.** On a computer, the ID, proof of address, company and supporting document steps offer "Use your phone instead", which opens a bottom sheet with a QR code and a link. The phone opens on exactly that step in the language the computer shows, is locked to it, and hands the flow back after it; the computer waits on a "Continue on your phone" view, locked, and can end the phone's session. Proof of address keeps its kind and country on a resume. It follows `deviceHandoff`: `false` turns it off.
- **Every question is a bottom sheet of the verification window**: the camera chooser, the language picker, the leave confirmation, the wrong-country notice and the sample documents rise from the window's bottom, draggable to close, with the scrim over the window only.
- **The verification window glides to each step's height**, and the window itself never scrolls; the step stands taller where a sheet needs room.

### Changed

- **"Send the code by", with WhatsApp the default.** The phone step's channel picker is replaced. Under the phone number one grouped-card row shows the channel: a tile with the channel's icon, "Send the code by" over the channel's name, and a "Change" button. It shows only when more than one channel is served for the number. WhatsApp is chosen by default when the channels for the number list it and Core serves `whatsappSender` (`toden`, `organisation` or `simulated`), or when it is the only channel; otherwise SMS. The channels for a number are Core's `countryChannels` list for the dial code's country when it has one, else `channels`, and the default is worked out again when the country changes. Change opens a bottom sheet, "Send the code by" / "Choose how you get your code", listing only the channels Core serves, the chosen one tinted and ticked. The rows are a radio group, a pick closes the sheet, and Escape, back or the close button close it. The row is one button named "Send the code by WhatsApp, change".
- **The WhatsApp press is the opt-in.** With WhatsApp chosen the main button reads "Send code on WhatsApp" (Core's words, English in every language, not customisable). A press sends `via: 'whatsapp'` with `consent: { whatsappOptIn: { noticeId, locale: 'en', shownAt, fallbackShown: false } }`, `noticeId` being `whatsapp_otp_toden_v4` (Toden's sender, and `simulated`) or `whatsapp_otp_v4` (the organisation's own account) and `shownAt` the time of the press in UTC; Core records "Send code on WhatsApp" as the text shown. With SMS chosen it is the ordinary "Send code", with no consent. Consent is per send and only from a press of a control labelled "Send code on WhatsApp": the main button, or the code screen's "Send code on WhatsApp" pill after a WhatsApp send was answered by SMS. A resend of the code on screen (`POST /contact/resend`) carries none, since Core keeps the first. Any other new code for a WhatsApp step ("Send a new code", or a fresh code Core asks for by itself) returns to the entry screen for a new press instead of sending with a consent nobody gave. The step names the channel Core actually used (`deliveryChannel`), in either mode. `test/whatsapp_optin_vectors.json` in the Flutter package pins the rules for all three SDKs.
- **The phone and email entry screens, laid out as the chip introduction.** Each opens with its icon in two soft rings beside a title and one line: "Confirm your phone number" with "We'll send a code by WhatsApp or SMS to check it's yours." (naming only the channels offered for the number), or "Confirm your email" with "We'll send a code to check this address is yours." A business flow keeps its business line, and a workflow that customised `contact.email.intro` keeps its words. The field (with its Test data control) and the "Send the code by" row follow, then the main button and the rates line. The header keeps only the step's title.
- **The code screen, laid out the same way.** It opens with the channel's icon (the WhatsApp mark, a message bubble or an envelope) beside "Enter the 6-digit code" ("6-character code" for letters and digits), which names the field, and where to look ("Open WhatsApp to find your code.", "Check your messages for your code.", "Check your inbox and spam folder."). In Sandbox and Development one slim pill in the brand colour says "Test mode Use 000000. No real code was sent." (zeros of the code's length). The cells are 48 wide and 64 tall with large characters, from the start edge, narrower only when the row cannot hold them. The delivery status sits under the cells, and right under it small bordered pills: "Resend code" with a refresh glyph and, beside it, the other channel: "Get it by SMS" after a WhatsApp code (the new default for `contact.code.textInstead`, which resends the same challenge by SMS with `switchTo: 'sms'` and no opt-in; your own wording still wins), or "Send code on WhatsApp" with the WhatsApp mark after a WhatsApp send was answered by SMS. They wrap when narrow, away from the main button so neither is pressed by mistake. "Get it by SMS" shows only while Core still allows another code for the challenge. A wrong-code alert follows, then a grouped card: the number (international format) or address with "Sent on WhatsApp" / "Sent by SMS" / "Sent by email" and a "Change" back to the field, still filled in, then "Keep this code private" with "No one from Toden or {company} will ask for it." ("Don't share it with anyone." when the organisation's name is unknown). Then "Verify code" and the rates line.
- **The code cells animate.** A typed character pops in from half size with a slight overshoot (240 ms), the focused cell lifts a little, a pasted or autofilled code fills in left to right 35 ms apart, a deleted character shrinks and fades out, and a wrong code tints the cells in the error colour and shakes them once (320 ms, 10 px). Only transform and opacity animate, input is never delayed, and the cells animate wherever the step is drawn. Reduced motion turns the movement off and keeps the colours and words.
- **Fields: Optional instead of asterisks.** Every input is labelled plainly when required and carries a small Optional pill when not; no field shows an asterisk. Fields keep their original bordered look, a field's picker opens across the whole field, and the business details form shows errors once a field is left. The date field shows its calendar; no other business details field carries a decorative icon. The mixed supporting documents intro now reads "Upload the ones marked Optional if you have them."
- **One sheet header everywhere.** A sheet's handle and close stay pinned while its hero and title scroll, with a compact title and a hairline once scrolled; the close beside a hero is a 32 px circle in a 44 px target. A sheet's grouped list runs to the sheet's edges. The language sheet opens on the globe with its search pinned.
- **The environment banner keeps one line**, with the picked test result in the note's place.
- **Nigeria's PVC is listed as Voter's Card**, and named as the voter's card outside the picker ("Checking your voter's card").
- **The drop-off insights cover the engine's resend.** A resend Core accepts is recorded on the step log as `code_resent`, and one that never reaches Core as `network_error`. The delivery status checks record nothing.
- **The SDK reports itself as 4.9.0** in `X-SDK-Version` and the device metadata.

### Fixed

- **The selfie is only taken from a frame that passed the face gate**; a photo taken as the face leaves is dropped and the person goes back to the gate.
- **An iPhone used as a computer's camera is never mirrored**: it is the back camera pointed at the document.
- **A camera that answers the frame-rate limit with a smaller picture** is asked again for the full size.
- **Document capture frames the card from its own edge**, not a printed band inside it (the back of a voter's card lost its top).
- **The white line round the document guide** follows the card as it is held and closes as the photo is taken, instead of showing after the photo.
- **A sheet opening no longer scrolls the whole window up.**
- **The business details form:** no red asterisks, the register note only where a register is checked, an empty company type is asked again, and an incorporation date cannot be after today. The test result now reaches the company check run on Continue, so a picked "Not found" shows the not-found path.

### Known gap

- **Session id in the status URL (Core follow-up, not fixed in the SDK).** `GET /contact/challenges/:id` carries `sessionId` in its query, where proxy and access logs can keep it; moving it to an `X-Session-Id` header needs Core to accept that header (listed in CORS; handoff session first, then the header, then the query) and to redact the query in its logs.

## 4.8.0

No breaking API changes. Things to check in your integration:

- **The flow speaks 59 languages.** `language` now shows the whole flow in that language, not only your custom texts: a supported code (`fr`, `pt-BR`, `ar`) or `auto` for the browser's own. A new `languageSelector` prop adds a language button to the header. A workflow may set both; your props win. New exports: `SUPPORTED_LANGUAGES`, `AUTO_LANGUAGE`, `matchLanguage`, `isRightToLeft` and the `SupportedLanguage` type.
- **The ID's country is no longer picked from the visitor's location.** On a flow that offers several countries, the country row opens on the country your app passed, else the country of the phone number it passed, else the workflow's primary country. The IP and the browser's region only suggest. If your flow relied on the location to fill it in, pass `country`.
- **Two customisable texts now name the document.** The chip step's `nfc.title` and `nfc.description` take a `{document}` placeholder, filled with the chosen ID ("Scan your passport's chip"). A workflow's own wording for them is shown as written; add `{document}` to it to name the document too. Many texts that were fixed in English are now translated; they are not in the customisable list.
- The submission now carries the language the flow was shown in (`metadata.device.flowLanguage`) and, on a business check, `userData.businessName` when you pass it.

**Deploy note for Toden:** this needs the Toden server release that ships with it. Against an older server it degrades safely: a workflow's own language is not applied (your `language` prop still is), the voice speaks English, a blurry document is not asked for again, the business name is ignored, each document's capture method is not recorded, Toden's selfie check does not ask again for a black and white selfie (the SDK's own camera check still runs), and a password-locked PDF is not refused at upload. Toden can switch the camera colour check off, for everyone or for one organisation, without a release.

### Added

- **The flow in 59 languages.** Every screen, sheet and message, the names of countries and IDs, and dates are shown in the chosen language; Arabic and the other right-to-left languages are laid out from the right. Each language's texts load only when that language is used.
- **A language button in the header**, a globe beside the language's code (`EN`, `PT-BR`), on every screen but the full-screen cameras. It opens a searchable list of every language, as a bottom sheet on a phone. The continue-on-your-phone screen has it too, and the language picked there carries over to the phone.
- **The liveness voice speaks the flow's language**, with a voice matched to the language's region; where there is none, the browser's own voice in that language, else English as before. Where the document names a holder's nationality other than its own country (a residence card held by a foreign national), the voice is matched to the holder's.
- **A blurry document photo is taken again before submitting.** When the capture check reads a photo as too blurry to read, the person is asked to retake it, after a cut-off document and with no way past it. The verification would otherwise fail on it after it was charged.
- **Suggested countries for the ID.** The country sheet lists the likely countries first, each tagged Suggested: the country your app passed, the phone number's, the workflow's primary country, the visitor's location and the browser's region, at most three.
- **Camera or file, for each document.** The SDK now tells Toden whether each document was scanned with the camera or uploaded from a file (the ID's sides, proof of address, supporting and company documents, and the address photo), shown on the result.
- **A camera showing no colour is refused before the liveness and before a document photo.** An infrared camera (a computer's face-unlock camera, or night vision in a dark room) gives a black and white picture that the face match and the liveness checks cannot use. When about a second of the feed has no colour, the liveness does not start and no document photo is taken, automatic or by the shutter, and the person is told, in the flow's language, to turn on a light or switch to another camera. Where the computer has more than one camera a Switch camera button opens the next one, and a camera found without colour is not opened again at the next step. The flow carries on by itself once colour appears. A selfie Toden's check reads as black and white is asked for again with the same sentence. The drop-off view counts it as `camera_no_colour`.

### Changed

- **The ID's country opens on the person's own country, or empty.** See the integration note above. On the country step of a flow that keeps it separate, no row is marked before a pick, the suggested countries sit at the top, and the country your app passed is no longer marked as chosen.
- **The header's controls** (language, theme, close) share one soft capsule, with one hover highlight that glides between them. Keyboard focus shows as that highlight with a hairline border, and a dialog opens focused on itself rather than on the first header button. The consent screen's header is as tall as the mobile SDKs'.
- **The check and chip screens name the document.** "Checking your passport" while a photo is checked, "Scan your passport's chip" and "Hold your passport flat…" on the chip step, and "These details come from your passport's secure chip" after it, instead of the word "document", in every language.
- **The picture before the document camera** spans the column, as on the mobile SDKs.
- **Document photos are shown as cards, with a viewer to zoom and turn them.** Every captured or uploaded document (the ID's sides, proof of address, supporting and company documents, the entrance photo) is drawn at the document's own shape with an ID card's corners, its side named above it, as on the result in the console. Tapping it opens a viewer to zoom (pinch, double-tap, the wheel or the buttons) and to turn the picture a quarter at a time; turning it changes only the view, never the photo sent. A two-sided ID is reviewed as one large card with a Front / Back tab; switching sides, by the tab or a sideways flick on the card, turns the card over as the scan does. Retake names the side shown, and a side the check wants again is marked on its tab.

### Fixed

- **A business check's proof of address is checked for the business's name.** `userData.businessName` is now sent with the submission; it was dropped before, so the document was compared with the person's name.
- **The names of Nigeria's NIN and BVN** read in full in another language.
- **A password-locked PDF is refused with a clear message** instead of leaving the verification waiting. Proof of address, supporting and company documents say, in the flow's language, to upload a copy without the password, or a photo or screenshot of the page.
- **The hosted link's language list scrolls** with the mouse wheel and a finger, not only by dragging its scroll bar.
- **"Driver's Licence" in UK English**, in the ID list, the titles and the ID number messages, as the rest of the flow is written. The name Toden sends is recognised in either spelling, and the sample card in the capture guide now shows the same name.



## 4.7.0

No breaking API changes. Things to check in your integration:

- New text keys: `presence.check.checking`, `presence.check.handoverTitle`, `presence.check.handoverDescription`, `presence.check.retake`, `presence.check.noFace`, `presence.check.blurry`, `presence.check.dark` and `presence.check.small` for the selfie check, and `uploadDocument.check.issuedIn.*`, `uploadDocument.check.switchCountry`, `uploadDocument.check.scanFrom`, `uploadDocument.check.uploadFrom`, `uploadDocument.check.chooseCountry`, `uploadDocument.check.youChose`, `uploadDocument.check.yourDoc`, `uploadDocument.check.seeOptions` and `uploadDocument.check.doc.*` for the wrong-country sheet. The retired `uploadDocument.badge.required`, `uploadDocument.badge.frontSide`, `uploadDocument.badge.backSide` and `uploadDocument.progress` stay in `DEFAULT_TEXTS`, unused.
- The address intro's `address.intro.badge` and `address.intro.step1.stage`, `step2.stage` and `step3.stage` texts are no longer customisable: the redesigned intro does not show them, so the console no longer offers them. They stay in `DEFAULT_TEXTS`, unused.
- Corners and the soft cards' colour follow the workflow differently (see Changed): check a branded flow's look before releasing.
- The exported `WorkflowResolutionResponse` type names the flow `workflow`, as the server has always sent it; it was typed `flow`, which was never set. `StartSessionResponse` gains `workflowVersion`.

**Deploy note for Toden:** this needs the Toden server release that ships with it. Against an older server it degrades safely: no selfie is asked for again, the wrong-country sheet falls back to 4.6.0's notice, a resumed session walks the latest workflow version as before, and a business mount with no workflow is refused as before.

### Added

- **A document from another country is asked about in a sheet.** When the capture check names the country a document is from (a Ghanaian passport while Nigeria is selected), a sheet opens over the review with that country's flag, the two countries side by side ("You chose", "Your passport") and, when the flow offers that country with the same ID, a Switch to {country} button that moves on with the photos already taken: nothing is scanned, uploaded or read again. Otherwise it offers Scan another document (Upload another document for photos picked from the device) and, where the flow offers more than one country, Choose another country; picking the document's own country there brings the person back to the review with their photos. Put away, the sheet leaves a one-line reminder with See options. The check now waits up to 20 seconds for the server's full read, and the back's check names the front's upload so both sides are read together.
- **The selfie is asked for again when the face cannot be compared.** After the selfie uploads, the SDK asks the server whether the face comparison can read it. No face it can read: the liveness step is taken again. Blurry, too dark or too far away: the person is asked to take it again, with Continue anyway. After two retakes Continue anyway is always offered, and an error or an 8 second wait asks nothing. Flows that skip the selfie review wait for the answer, showing "Checking your selfie" meanwhile, and show the review only when it asks for a retake.
- **The email and phone steps open filled in.** The email step opens with `userData.email` and the phone step with the phone number your app passed (international format), ready to send when it is valid. The person can still change either before verifying it.
- **Multi-ID per country.** A workflow that verifies several IDs can run a single ID in a country it switches multi-ID off for (`countries[].multiId: false`), while its other countries keep multi-ID.
- **KYB without a workflow.** A mount set up as a business with no workflow (subject type `business` with its business block) now starts its session as a business one, so the business submission runs from that config. Before, the session was filed as a person's and the submission was refused (`workflow_subject_mismatch`). Toden turns KYB without a workflow on per organisation; until then the start is refused with `business_verifications_disabled`. A person's mount and a workflow mount send exactly what they sent before.
- **A resumed session runs the workflow version it started on.** The server judges a submission by the workflow version its session was started with. When the workflow was republished while someone was part way through, a resumed attempt walked the new version and could be refused at the end (for example `bank_account_required` for a bank step the new version no longer has). The SDK now switches to the session's own version before it restores the person's progress. A fresh session, or one on the current version, is unchanged.
- **The Toden mark in the selfie window.** The face window of the liveness camera carries the Toden mark as faint glass, as Toden's own sign-in page draws it, so the person still sees their face through it. Not on a white-label flow, whose attribution is the organisation's own.
- **Flags are ringed in their own colour.** The country lists, the chosen country, the step title and the wrong-country sheet draw each flag at a larger size inside a ring of the flag's own colour, as the bank list draws bank logos.
- **The step log records the applicant's choices.** Choosing the ID's country and ID type, and changing either, are recorded on the journey with what was picked before, so the console's timeline can show them.
- **A bigger document camera in a full-screen flow.** On a wide screen, the full-screen flow gives the document camera a wider column, held to the window's height so a short screen is not overflowed.

### Changed

- **A new look, one family of screens.** The screens and sheets are drawn in the chip step's language: an icon in two soft rings over a left-aligned title, one soft card holding the rows with a round tinted icon leading each and a fine line between them, and a tinted note for the one thing to know. Labels are in sentence case; there are no capitalised eyebrows.
- **No corner is rounder than the workflow's own.** `appearance.borderRadius` now caps every card and panel: the larger corner sizes stop at its value, so a workflow with 4px corners gets 4px cards. Circles, pills and the bottom sheets' outer corners keep their shape. With no corner setting, cards drop from 16 to 20px to the 12px base.
- **Soft cards take a shade of the brand colour.** On a light theme the soft cards are the surface colour with 5% of the primary colour mixed in, so they show on a white page and match the brand; on a dark theme they are the surface colour as before.
- **The document camera, redesigned** as the mobile SDKs draw it: a dimmed surround, breathing white corner marks, a white line round the frame as the person holds still, a tick for each side taken, announced to screen readers, one pill for the document and its side, and a white shutter that turns to hollow glass while held. The inline desktop camera shows the tick too.
- **The screen before the document camera** shows the document unboxed with a white line tracing round it as it is read, the tips as one card, the button at the foot, and the document's name in lower case mid-sentence.
- **The liveness camera looks like the document camera**: a black surround, dark glass for its instruction and step count, a white line round the window that breathes until a face is found, the document's tick for each step and for the selfie, and the document camera's back and close buttons. In a dark room the surround still turns light, because it lights the face.
- **The ID list** draws each ID as its own soft card with its icon in the brand colour.
- **Proof of address.** Each kind of document shows how recent it must be on its own line, the photo and file choices are two tiles side by side (the file tile still takes a dropped file), and an uploaded document is a card with Replace and Remove at its foot.
- **The address screens.** The address intro numbers its three steps, the saved address sheets and the success screen's address check use the soft card, and the address check marks its first step done.
- **Every sheet and dialog** has a larger left-aligned title and its body in the soft card. The option list and country picker keep their own style; the option list is drawn as the country picker's.
- **Supporting documents** show each document as a soft card whose icon carries its number, then a green check once provided, and upload areas have no dashed outline.
- **The chip step in the builder preview** shows the read as one ring that fills, the simpler moving illustration and the details as one card.
- **An ID list with one ID is not shown.** Where the flow offers one ID (a single-ID flow, or a multi-ID check narrowed to one, such as BVN as the second ID), it is picked and the flow goes straight to its number or capture. Back from there steps past the list: to the ID before it on a multi-ID run, else to the step before the list. The list still shows when the country is picked on the same screen.
- **Where the voice's gender is left open, 95 people in 100 hear a female voice.** A workflow with the voice set to any gender (the default) now settles on a female voice for about 95 people in 100, chosen from the person's own seed, so one person keeps one voice. A workflow that names a gender gets that gender.
- **"Checking your selfie" keeps the flow's own theme.** The bright screen that lights the face lets go once the selfie is taken, so a dark flow stays dark while the selfie is checked. A retake lights it again.
- **The document step no longer shows a "Required: {document}" band.** The header already names the document and, on a two-sided ID, the side.
- **The success screen is drawn as the mobile SDKs draw it.** An 88px badge with a ring, a larger title with the description under it, and the action at the foot of the sheet.

### Fixed

- **The address intro has a back button**, going back as the step under it does.
- **A multi-ID run survives a reload and Back.** A resumed run keeps the IDs it had committed (it used to submit with an empty ID type), Back works past a check that had one ID to offer, and the selfie no longer repeats the ID strip.
- **A later ID keeps what was typed when the person steps back out of it.** Going back to an earlier ID, or to the consent screen, and forward again finds the later ID with its number and photos still there.
- **The bank account step.** Its fields are checked as they are typed, as the ID number is, and a resumed run keeps the account it entered.
- **An ID screen opened with no ID picked on a multi-ID run reopens the last ID** rather than an empty "Scan Your ID Document" with every ID ticked.
- **The selfie camera runs at 1280x720 on a computer**, so the face in the window is sharp.
- **The builder preview walks multi-ID as the live flow does**: its stand-ins for the camera steps commit each ID and step back through them.

## 4.6.0

No breaking API changes. Two things to check in your integration:

- `VerificationErrorCode` gains `already_verified` and `verification_pending`, and `VerificationStep` gains `'bank-account'`: check exhaustive `switch` statements on `error.code` and in `onStepChange`.
- Closing mid-flow now asks "Leave verification?" first. The X, Escape and a click on the overlay no longer close the flow by themselves past the consent screen: `onClose` fires when the person picks Leave, and fires once per close.

**Deploy note for Toden:** this needs the Toden server release that refuses repeat verifications (toden-core #774). Against an older server nothing changes. The bank account step appears only when the server serves the workflow's bank account step, which it does only while bank account verification is on for the organisation. A refused photo names its ID on a multi-ID flow only with a server that sends it; against an older server Go back reopens the last ID, as before.

### Added

- **An end screen for someone already verified.** A workflow can refuse a repeat for a person already verified on it, and does by default in Live. When the server refuses the start, `<Verification />` now opens on "You're already verified" (or "We're still checking your details" while the earlier verification is being checked) with one Close button, instead of walking the person through every step only to be refused at the end. A refusal at submission ends on the same screen. `onError` fires once with the new code `already_verified` or `verification_pending`, and `error.details.verificationId` names the verification that already exists, so your app can show its own state. The screen is drawn like the success screen: a badge, the heading, a short description in the SDK's own words, and one Close button at the bottom. While the earlier verification is still being checked, the badge shows an ID card with a slowly turning arc (still when reduced motion is on), and a short track shows where it is: details received, being checked, then the result. The server's own sentence is not repeated on the screen; it reaches your app as the `onError` message.

- **A document from another country is stopped at the scan step.** The capture check now also reads the document's machine-readable zone. When it names a different issuing country from the one selected (a Nigerian passport while South Africa is selected), the review screen says so, with the selected country's name, and offers Change country (where the flow offers more than one) and a retake. There is no continuing past it, because the verification would decline it. The text keys are `uploadDocument.check.wrongCountry` and `uploadDocument.check.changeCountry`.

- **A bank account step.** When the workflow has the bank account step, the flow asks for the account the person, or the business, is paid into, and the server checks with the bank that the account is held in the verified name (on a business flow, the registered name). It covers Nigeria, Kenya and South Africa. On a person's flow it comes after the identity and address steps and before the questionnaire; on a business flow it comes in the business section, after the company documents; on a multi-ID flow it comes once, after the last ID and the selfie, and the account goes with the one submission. The step opens on "Country of the bank account", offering the workflow's countries (all three by default) and starting on the ID's or registry's country when it is one of them; with one country offered it is shown, not picked. The bank is picked from a searchable list showing each bank's logo in a ring of its own colour, or a bank icon where there is none. The fields under it come from the server for that country and holder: the account number everywhere, and in South Africa also the account type and the holder's ID number (a person) or company registration number (a business). That number is not asked when the person's South African national ID, or a South African registry, already gives it. Each field is checked before the person can continue ("Enter the account number."), spaces and dashes are removed before sending, and changing the country clears the bank and every field. An optional step offers Skip for now. A refusal about the account at submission brings the person back to this step. In Sandbox the real bank lists are shown, and the account number's last four digits choose the answer: 0000 matches, 1111 is a close match, 2222 is someone else's, 3333 does not exist and 9999 cannot be checked. The consent screen lists the step as "Confirm your bank account" ("Confirm the business's bank account" on a business flow), and `onStepChange` reports it as `'bank-account'`. The step's words are the SDK's own and cannot be reworded in the workflow editor.

- **"Leave verification?" before closing mid-flow.** The header X, a full-screen camera's own X, Escape and a click on the overlay now ask first: a bottom sheet on a phone, a dialog centred in the window on a desktop. Keep going is the default and holds the focus, Escape and a click outside the question mean Keep going too, and nothing under the question changes (the photo camera keeps running behind it). Leave closes the flow as the X used to, and `onClose` fires once. The line under the question says the person's progress is saved and they can come back to finish, or, when no session started, that it will not be saved. It does not ask on the consent screen, once submitted, on a screen that ends the flow, or with `disableClose`. While the question is up over the selfie check, the check waits: its timer stops and no frame is judged, so stopping to read the question can no longer end in "Time's up" or count against `maxLivenessAttempts`. Keep going restarts the current challenge with its full time, and Leave records no failed attempt. Over the document camera, auto-capture holds until the question is answered. The words are the SDK's own and cannot be reworded in the workflow editor.

### Fixed

- **Opening the flow again on the same page asks the server again.** The page kept the first run's session start for as long as it was open, so reopening the flow after a submission reused a session already submitted. The server never got to say the person was already verified, and on a computer "continue on your phone" failed with "Couldn't create the link". Every open now starts afresh; an attempt still in progress is resumed by the server, so nothing is duplicated.
- **On a computer, a refused repeat opens its own screen.** "Continue on your phone" gave way to an error when the server refused the start. It now closes and the flow opens on "You're already verified" or "We're still checking your details".
- **`onClose` fires once per close.** A second click on the X while the window was animating out reported the same close again. It now fires once per opening of the flow, whichever way it closes.
- **The desktop window has a close button and rounded corners.** On a wide screen the window had no X (only Escape and a click outside), and its corners were square whatever `appearance.borderRadius` said. The X now shows on every screen size, last in the header, and the corners follow `appearance.borderRadius` again, on the "Continue on your phone" window too.
- **"Continue on your phone" dims the page in the workflow's overlay colour.** It used plain black at 60% while the flow used `appearance.overlayColor`, so the page changed shade when the flow took over.
- **A submission tries the session once more.** The session starts when the flow opens, and the flow carries on if that fails, so a submission could go out without one: a business application that verifies its applicant was then refused at the last step with words about a session the person never saw. The submission now tries to start the session once more, and where the flow cannot go on without one it says "We could not start your verification. Check your connection and try again." before anything is sent, reported as `network_error`.
- **Picking a different ID drops the last one's evidence.** The earlier ID's photos, recordings and typed number stayed in the capture, so a number-only ID picked in place of a photographed one was submitted with that photo, and a document ID picked after a number-only one carried its number. Picking a different ID now clears them and keeps the selfie, Proof of Address and entrance photo; picking the same ID again keeps what it captured.
- **On a multi-ID flow, a refused photo names its ID and Go back reopens it.** Go back after a refused document photo reopens that ID on its camera with the refused side cleared. The IDs before it stay as they were and the ones after it are kept, so Continue returns to the step after the IDs with every ID in order. A refusal that names no ID reopens the last ID.
- **Back on a multi-ID flow never lands on a skipped selfie or an empty capture.** With the selfie switched off for the last ID, Back from the steps after the IDs (bank account, Proof of Address, supporting documents, address, questionnaire) opened a selfie that never ran; with no selfie, Back opened an empty capture screen. Back now steps into the last ID with what it captured.
- **A supporting document asked for because of the last ID is no longer skipped.** On a multi-ID flow the step after the last ID was worked out without that ID, so a supporting document required only by its type was skipped.

## 4.5.0

No breaking changes.

**Deploy note for Toden:** the fix below needs the Toden server release with the idle phone fix (toden-core #743). Against an older server, "Continue on this device" on an opened phone link says the verification is already open on the phone, as before.

### Fixed

- **"Continue on this device" works after the phone has opened the link.** It was greyed out as soon as the phone opened the QR link, so a phone left idle kept the person's verification and the computer could not take it back. The button now stays available, and so does "Stay here" in the mid-flow sheet: the server hands the verification back when the phone did no paid work, and the phone is then told the verification continued on another device. When the phone has already done paid work, or a check is still running, the person is told the verification is already open on their phone, as before.

### Added

- **Calling face re-authentication directly with a scoped publishable key.** The README shows how a page that calls `POST /biometric/authenticate` itself sends a user token from your server in `X-Toden-User-Token`, keeps it in memory only, retries once on `user_token_invalid`, handles the new 409 `selfie_already_used`, and redeems the proof with `expectedExternalUserId`. With a scoped publishable key, a `<Verification />` face flow (`biometric-authentication` or `biometric-enrollment`) will need a biometric user token on its start, which this release does not send yet: keep a legacy publishable key for embedded face flows for now. Every other `<Verification />` flow needs no user token.
- **API key expiry webhooks (your server only).** The `api_key.expiring` and `api_key.expired` webhook events go to your webhook endpoint, not to the SDK. Nothing in this SDK changes for them.

## 4.4.1

No breaking changes. No server release needed.

### Fixed

- **Hosted verification links open again.** In 4.4.0, every hosted link (the page a person opens from a verification link or the "continue on your phone" QR code) failed right after loading with "Something went wrong". The part of the flow that restores a person's saved progress now reads the workflow's settings from inside the flow, where they are available. Embedded `<Verification />` was not affected.

## 4.4.0

No breaking changes.

**Deploy note for Toden:** two things here need the matching Toden server release. The country following a person to their phone is kept on the session by the server; until then the phone opens on the workflow's own country. The voice chosen for each person comes from what the server says about each voice; until then a workflow with a voice speaks with it, and one without speaks with the device's voice, as before.

### Added

- **`country` chooses among a multi-country workflow's countries, and `lockCountry` removes the picker.** On a workflow that offers several countries, the `country` you pass is now the one the country picker opens on, listed first, ahead of the workflow's own country and the visitor's location. Add `lockCountry` and the person is not asked at all. A country the workflow does not offer is ignored, and on a single-country workflow nothing changes.
- **The country follows the person.** A phone that continues the session from the QR code opens on the same country, locked if it was locked. A hosted link can name one with `?country=GH`, and `&lockCountry=1` removes the picker.
- **A Toden voice by default, from the person's own country.** The liveness prompts are now spoken by a Toden voice unless the workflow names the device's own (`voiceGuidance.voice: 'device'`): a voice from the country of the document being verified (a Nigerian hears a Nigerian voice, a Kenyan a Kenyan one), else a neighbouring country's (a Tanzanian hears a Kenyan voice; Toden's own short list), else the workflow's `voice`, else an American voice. `localVoice` chooses how: `'any'` (the default), `'female'`, `'male'`, or `'off'` to skip the person's country and its neighbours; `localVoiceNeighbours: false` skips neighbours only. One voice is chosen per person (by `userId` when you pass one) and kept for the session.

### Changed

- **The device's voice is no longer the default.** A workflow or app that names no voice used to speak with the device's voice; it now speaks with a Toden voice as above. Set `voiceGuidance: { voice: 'device' }` to keep the device's voice. A prompt with no Toden clip (a workflow's own wording, a language other than English) is still said by the device's voice.
- **A document cut off by its photo must be taken again.** When the capture check says the document runs off the photo, the review offers only the retake. "Continue anyway" is still offered for a face or a barcode that could not be read. The verification fails a cut-off document, so continuing only spent the attempt.
- **Sharper document photos.** The document camera asks for 2560 by 1440 on a capable phone (1920 by 1080 otherwise), and the photo is compressed once, at JPEG 0.95, up to 2600 pixels on its longer side. A card's barcode keeps its bars, so it can be read from the photo.
- **The photo waits for its recording.** No photo of a document side is taken until that side's recording has run 2.2 seconds: the automatic photo is held while the card stays found, and the shutter waits out the remainder. The back's recording now starts with the turn-over. A shorter recording could not be checked against its photo.
- **Bigger country rows.** A country in the picker is a 40 pixel flag in a 72 pixel row (it was 32 in 64), easier to pick with a thumb.
- **The sample of a Nigerian voter's card and driver's licence matches the card.** The voter's card back shows its two barcodes at the top and its front shows none; the Nigerian licence back shows its short barcode at the top right with the large block under it. Other countries' licences keep the general sample.

### Fixed

- **A resumed session cannot bring back a country the flow no longer offers.** A session saved on one country and reopened with another locked used to open on the saved one. It now starts again on the country the flow offers.

## 4.3.0

**Deploy note for Toden:** Toden voices need the matching Core release, which serves the voice manifest and clips (`/api/kyc/assets/voices/…`) and lets an organisation pick a voice in the workflow builder. Until then, and while the `voice_guidance.voices.enabled` switch is off, the manifest answers 404 and every prompt is spoken by the device voice as before.

### Added

- **Core picks the head directions.** With head directions, each liveness attempt asks Core which directions to ask for and in what order (`POST /api/v1/liveness/directions`, a fresh plan per attempt), asks exactly those, and names the plan in the liveness claim, which Core checks when the verification is processed. The first instruction waits a moment for the plan; without one (an older Core, or no answer in time) the SDK picks its own as before, and Core records that no plan was named.
- **Head directions for the liveness camera** (`livenessGestureSet: 'directions'`). The camera asks for head movements from turn left, turn right, look up and look down: three unless the workflow sets two or four (`livenessDirectionCount`), always with at least one head turn, picked and ordered for the session. Each direction is said, written and shown: the gesture face turns that way, and the line round the window is cut into four sides, of which the one to turn to lights up in amber and thicker, and turns green when it is done. The sides still to do are a quiet white line, and a soft shadow keeps the line readable over a pale wall or a dark room. The amber can be changed with the CSS variable `--verification-attention`. When they are all done the line closes into one green ring. Going the wrong way never fails the check. The classic gestures (nod, turn, blink, smile) stay available as `'classic'`, which is also what a workflow without the setting asks for. New workflows start on head directions in the workflow builder.
- **A pause before the first gesture.** Once the face is in place the camera says "Hold still" for a moment before asking for anything, and prompts that follow one another are now a breath apart.

- **Toden voices for the liveness prompts.** A workflow can now pick one of Toden's own voices for the spoken liveness instructions (`voiceGuidance.voice`, for example `'lyra'`), and your app can set one with the `voiceGuidance` prop. When the liveness step opens, the SDK fetches that voice's recorded clips from the Toden server in the background and plays them in place of the device's speech engine. Nothing waits on them: a prompt whose clip has not loaded, a language with no clips, a workflow's own wording, or any clip that fails to load or play is spoken by the device voice, exactly as before. The clips come from the server the SDK already talks to and play through Web Audio, so a site with a Content Security Policy needs no new directive. Without a voice nothing is fetched. The `voiceGuidance` prop now overrides the workflow's setting key by key: `{ voice: 'rory' }` keeps the workflow's `enabled` and `language`, and `voiceGuidance={false}` turns guidance off for your app whatever the workflow says. Before, the workflow's setting replaced the prop.

### Fixed

- **The liveness step loads on a slow connection.** Each source of the face tracking files had 25 seconds to download about 5 MB and start. Below about 2 Mbps that was not enough: the step gave up on the Toden server while the files were still arriving, downloaded them all again from the public CDN alongside the abandoned downloads, missed its 25 seconds too, and showed "Failed to load liveness detection". A source is now given up only when it fails: it does not answer within 15 seconds, the start fails, it answers one of the files with an error, or nothing has finished for two minutes. A source that is only slow is waited for, and its files are downloaded once.
- **The selfie review looks as the camera did, with the face in the window.** After the liveness camera took the selfie, the "Selfie captured" screen spread the tightly cut photo over the whole camera area, so on a desktop the face was enlarged past the window. The review now shows the camera picture the selfie was taken from, as the camera showed it and under the same light blur, with the face moved to the middle of the window. If the face was held so close that it would spill over the window, the picture is made smaller until it fits. The photo that is uploaded has not changed.
- **The face window grows with a full-screen desktop camera.** The window for the face stopped at 330 pixels wide on a desktop, which suits the modal. With the camera filling a large screen, the picture was drawn much larger while the window stayed the same, so people had to move well back from the screen to fit their face in it. The window now grows with the screen: about 455 wide on a 1440 by 900 screen and about 660 on a 2056 by 1204 one. The modal and phones are unchanged.

### Changed

- **No step count on screen during head directions.** The four-sided line already shows how far along the check is, so "Step 1 of 3" under the camera is now for screen readers only, which do not see the line. The classic gestures keep the count on screen.
- **"Good. Now flip your card over to scan the back."** The turn-over line starts "Good." to match what is said after each gesture. A workflow that sets its own `uploadDocument.flipBanner` keeps it.
- **A passed gesture is said "Good." in place of "Great!".** Said after every gesture, "Great!" sounded over-excited; "Good." is calm and shorter. The same word on web, React Native and Flutter, and in every Toden voice. A workflow that sets its own `presence.challenge.passed` text keeps it.
- **A face icon acts out each liveness gesture.** The cartoon picture that acted out each gesture above the camera window is gone. In its place a face icon, in the manner of a phone's face unlock, pops up in the window, acts out the gesture being asked for once (turn, nod, blink or smile), and goes, quicker than it came, so the person has the window to themselves. It comes back only if they stop responding (nothing done with their face for 5 seconds), and stays away while they are asked to move into place, for the flash and the hold-still check, and once the gesture lands. The instruction above the window still says each gesture in words. It is a picture only: hidden from screen readers, and a single pose when the device asks for less motion. It never touches the camera picture, so the recording, the selfie and the flash check are unchanged. A workflow can turn it off with the new `livenessGestureGuide` setting (the builder's "Show each gesture" switch); the `livenessGestureGuide` prop does the same. It is drawn in white lines, as the line round the camera's window is.
- **The screen before the liveness camera shows what is coming.** In place of its face icon and the tinted box round it, the "Let's confirm you're really here" screen now shows a small copy of the camera's window, standing on the page by itself, with a cartoon person in it. They come in once and settle, then turn, nod, blink and smile in a loop, while the line round the window fills green one part per gesture. Each gesture ends as it does in the camera, with a light green cover over the window and a tick that pops up at once; when the four parts have joined, it starts again. A passive check shows them holding still while the line closes. It is a picture only: hidden from screen readers, and still when the device asks for less motion. The sentence under the title is gone, since the picture now says it; a workflow that has written its own sentence there (`primer.selfie.body`, `primer.selfie.bodyPassive`) still has it shown. The person is painted in shades of the workflow's own colour, skin, hair and clothes alike, so they have no skin colour and stand for anyone. The character is "Toon Head" by Johan Melin, used under CC BY 4.0, with short hair of our own.
- **The builder preview's liveness heading names no method.** The preview stood in for the camera with "Confirm you're present" and "Real users complete gesture challenges and a selfie here", which was wrong for the flash and passive checks. It now shows the real step's own heading ("Face check" and its description, or the workflow's own wording for them), and a passive check's own intro screen.
- **The screen before the document scan shows a scan.** In place of its icon, the document screen's tinted box now shows the document the person chose within the camera's frame marks, drawn with the same sample the camera's guide shows: a line of light reads it, a light green cover and a tick say it worked, and a document with two sides turns over to its back, which is read the same way. A passport page, or any one-sided document, is read again after a rest. It is a picture only: hidden from screen readers, and still when the device asks for less motion.
- **The document step names the document, and says "Passport".** The screen before the document camera no longer repeats a title and a sentence under its picture ("You're about to scan your ID" and "We'll photograph your document…"): the step's heading above already names the document and says what to do. A workflow that has written its own title or sentence there still has it shown. The checklist names the document ("Have your Passport with you") and says the scan "Takes a few seconds", not "about a minute". The three texts take a `{document}` placeholder, so a workflow's own words for them can name it too. A passport is called "Passport" throughout the step, in its heading ("Capture Your Passport"), the "Required" badge and the camera's hints, not "International Passport".
- **The builder preview's document heading is the real step's.** "Scan your document" and "Real users capture the front (and back) of their ID here" are replaced by the heading the document step really opens with (for example "Scan Front of Your National ID" and its line), or the workflow's own wording for it.
- **The face check's list starts with what to take off.** "Put your face in the circle" is gone from the list before the liveness camera: the picture above it shows the window, and the camera says so when the face is not in it. The other three lines are unchanged. A workflow's own words for that line (`primer.selfie.checklist1`) are no longer shown on the web.
- **A one-sided document is scanned, in the same words as the others.** The heading for a passport or a one-sided card read "Capture Your Passport" and "Photograph your Passport. Position it within the frame and hold steady." It now reads like the two-sided ones: "Scan Your Passport" and "Place your Passport within the frame." Only the defaults change (`uploadDocument.title.capture`, `uploadDocument.description.capture`): a workflow's own words are kept.
- **No "I've turned it over" button.** After the front of a two-sided card is captured, the prompt that turns the sample card over no longer has a button to skip its wait: it moves on to the back by itself, after the same wait as before.
- **The card turns over in the camera's frame, and the camera keeps running.** After the front of a two-sided card was taken, the camera switched off, a separate, smaller sample card turned over in a layout of its own with the frame gone, and the camera started again behind a spinner for the back. The camera now stays on from the front to the back, and the sample already in the frame turns over where it stands, at the same size and with the frame around it, under the instruction to turn the card. The back's sample then stays in the frame for the back scan and fades as the front's does. The header already names the back, so nothing moves when the back scan starts.
- **"Liveness Check" is now "Face check".** The title of the liveness step uses a word people know. Only the default changes (`presence.title`): a workflow that sets its own title keeps it.
- **No gesture picture files.** The SDK no longer ships the `gifs/` folder (about 1.8 MB) or loads a picture per gesture. `assetsBasePath` now only points at your own copy of the face tracking files (`<assetsBasePath>/face-mesh/`); if you set it only for the gesture pictures you can remove it, and the copied `gifs/` folder on your host is no longer read.
- **Plainer liveness instructions, the same on every Toden SDK.** The prompts drop "Kindly", use UK spelling, and now read and sound the same on web, React Native and Flutter, which lets a Toden voice clip match them. Only the defaults change: a workflow's own wording is still shown, and spoken by the device voice.
  - "Kindly position your face in the circle" is now "Position your face in the circle"
  - "Kindly move closer" is now "Move closer"
  - "Kindly move further away" is now "Move further away"
  - "Kindly center your face" is now "Centre your face"
  - "Kindly look straight at the camera" is now "Look straight at the camera"
  - "Kindly hold still" is now "Hold still"
  - "Kindly come back to position" is now "Move back into position"
  - "Too bright, reduce glare" is now "Too bright. Reduce the glare"
  - "Kindly nod your head" is now "Nod your head"
  - "Kindly turn your head" is now "Turn your head"
  - "Kindly blink your eyes" is now "Blink your eyes"
  - "Kindly smile" is now "Smile"
  - "Hold still" before the screen flash is now "Hold still. The screen will flash briefly"
  - "Kindly move away from bright light and hold still" (the flash retry) is now "Move away from bright light and hold still"
  - "Kindly hold still..." at the final capture is now "Hold still…"
  - "Time's up. Let's try again." is now "Time's up. Please try again."
- **Spoken prompts take turns.** A prompt is no longer cut off when the next one comes: the new one waits until the one being said has finished, then a short pause, and only the newest waiting prompt is said, so guidance that changed twice meanwhile does not fall behind. Cut-off prompts ran into each other ("Hold sti- Turn your head") and could be heard as one garbled instruction. The SDK also unlocks audio on the person's first tap anywhere on the page, so a Toden voice plays even when the flow reaches the camera without the liveness step's own Start button.
- **A better device voice.** When no Toden voice plays, the SDK now picks the more natural-sounding voices the browser offers in the language (Edge's "Natural" and "Online" voices, Chrome's Google voices, Apple's "Premium" and "Enhanced" ones) ahead of the default local voice, and speaks at a natural pitch rather than slightly raised.

## 4.2.0

No breaking changes: upgrade with `npm install @toden/react@4.2.0`.

**Deploy note for Toden:** the letters-and-digits code and the work-address message need the matching server release, which sends `alphanumericCode` in the workflow and the `corporate_email_required` reason. Until then the code field stays digits only and a refused address shows the existing message. The declined screen likewise needs the server release that adds `declineOnLastAttempt` and the `session_declined` refusal, and the limit on liveness attempts needs the server release that adds `maxLivenessAttempts` and `/api/kyc/liveness/failed`. Until then no failure is counted and Try Again works as before.

### Added

- **Codes with letters as well as digits.** When a workflow's email or phone verification turns on `alphanumericCode`, the code field accepts letters and digits, upper-cases them, and opens a capitalising keyboard with autocorrect off. Paste and one-time-code autofill work the same way, and the instruction asks for the "6-character code". Digits-only codes are unchanged.
- **A clear message for work-address-only workflows.** When email verification takes work addresses only (`corporateOnly`) and the person enters a free-provider address, the SDK asks for a work email instead of showing a general error.
- **A screen for a session declined after too many incorrect codes.** A workflow whose email or phone verification sets the new `declineOnLastAttempt` declines the session when a code's attempts run out, and the server then refuses the session with `409 session_declined`. The SDK now ends the flow on a declined screen ("We couldn't verify your email address" or "We couldn't verify your phone number", or "This verification has ended" when the refusal comes at the hosted link) with the server's message and one Close button, and fires `onError` once with the new `session_declined` code, the same way a cancelled session does. The "continue on your phone" screen on a computer stops waiting and shows the same declined screen when the phone's session is declined. It never shows "Something went wrong / Try again".
- **A limit on liveness attempts.** On by default: 3 failed face checks, unless the workflow sets `maxLivenessAttempts` to 1 or 2, or turns the limit off with `false`. Each failed face check is reported to the server, and the failure panel adds how many attempts are left ("1 attempt left." or "2 attempts left.") under its message, shown as a small warning: an amber pill with a warning icon. At the limit the server declines the session (`session_declined` with reason `liveness_attempts_exceeded`), and the flow ends on the declined screen ("We couldn't verify your face") with the server's message and one Close button, firing `onError` once. A camera that cannot start, a detector that cannot load and a failed upload are not counted, and if the report cannot reach the server Try Again works as before. The builder preview never reports.

### Fixed

- **A used-up code can no longer be typed into.** Once a code's last attempt is spent (`attemptsRemaining: 0`, or a later `too_many_attempts`), the code field, paste and auto-submit are disabled, the message asks for a new code, and the main button becomes "Send a new code". Sending one clears the field and turns it back on. Before, the field stayed open and every entry just failed.
- **Document recordings survive a resumed session.** The recording of each document side was held in the browser until submission, so a session finished later (a reload, or coming back the next day) submitted the photos without it. It is now uploaded as soon as it is made, with the photos, as the React Native SDK already does.
- **Code errors are easier to see.** A wrong, expired or used-up code now shows in an alert box under the field, read out by screen readers, instead of a line of small red text.
- **A wrong code clears the field**, so the next try starts empty.
- **Enter sends.** Pressing Enter in the email, phone or code field does what the main button does: sends the code, or checks it.
- **Code boxes the size of the mobile SDKs'.** The boxes share the field's width at the React Native and Flutter shape and stop at 56px wide, so a short code or a desktop screen keeps phone-sized boxes, centred.
- **No horizontal scroll bar under the code field.** The field's hidden input was wider than the boxes, to make room for a password manager's icon.
- **No Close button that does nothing.** A full-page hosted link that ends on the cancelled or declined screen has nothing to close to, so it no longer shows Close. Inside your app, Close works as before.
- **A failed face check's message is never cut off.** "Time's up. Let's try again." and Try Again now rest on the bottom edge at their full height. They were squeezed into the strip under the camera window, which on a short screen cut off the top of the panel.
- **A document side is submitted with its own recording, or none.** A recording uploaded for an earlier capture of a side could still be submitted after that side was captured again: one restored with a resumed session took the place of the new recording, and a photo chosen from the device was submitted beside it. A new capture of a side now drops the side's earlier recording, and an upload that finishes after its side was retaken is dropped. A back captured for a two-sided ID picked earlier is no longer submitted with a one-sided one.

### Changed

- **Your organisation's logo by default, and a workflow's "None" wins.** With no `appearance.logo` from your app or the workflow, the flow shows your organisation's logo from the dashboard, as `'default'` does (it showed none). An empty `appearance.logo` (`''`) means no logo, and the workflow's value wins over the logo your app sets, as its theme does.
- **The flow follows the device's light or dark setting by default.** When neither the workflow nor your app sets a theme, the flow now opens in the applicant's device setting (`system`). It used to open in whatever mode the host page was in. Set `appearance.theme` (or the workflow's theme) to `light` or `dark` to pin it.
- **The chip step's preview shows the read applicants see.** The web SDK never reads a chip, but the builder preview of the step now plays the read the way the mobile SDKs show it: "Waiting for the chip", then each step ticking off. It no longer shows a pulsing "Waiting for your document…" line, or a note about desktops and phones without NFC, which was for the organisation, not the applicant (the builder's chip panel says it now). The `nfc.deviceNote` text is gone; a value set for it is ignored. New defaults, shared with the mobile SDKs: `nfc.description` "Hold your document flat against the back of your phone until it's read.", `nfc.waiting` "Waiting for the chip", `nfc.skip` "Continue without the chip".
- **The chip step's preview opens on the explanation the phones now show** (laid out like the address-monitoring explanation: how to hold a passport or card, then Continue) before it plays the read.


## 4.1.0

No API changes: upgrade with `npm install @toden/react@4.1.0`.

**Deploy note for Toden:** `sandbox-api.toden.co` and `api.toden.co` must be serving before this release reaches integrators (both answer today). The cut-off document retake needs the server's `complete` answer on the capture check. Until that server release, it never shows.

### Fixed

- **Verification codes can be typed.** In 4.0.0 the boxed email and phone code field rejected every digit typed; only pasting worked. It now accepts typing, paste and one-time-code autofill.

### API hosts

- Each environment now has its own host, as the docs list them: `pk_test_` keys go to `https://sandbox-api.toden.co` and `pk_live_` keys to `https://api.toden.co`. Both used to go to `https://trust.myaza.app`.

### Document capture

- A redesigned full-screen camera on phones: a top row with back, the document and the side, an instruction that shows its state, and Upload, the shutter and Light along the bottom. The desktop camera uses the same controls and never lets the guide touch them.
- A document that runs off the photo asks for a retake, beside the existing face and barcode checks ("Continue anyway" stays).
- The cropper: a NIN slip gets an upright box on phones, Rotate turns the photo a quarter at a time, and on phones it opens full screen with clearer handles. Its button reads "Use photo".
- "Take a photo" opens the SDK's own camera on desktop as well as phones, for proof of address, supporting documents and the entrance photo.
- Supporting documents can be captured with the camera, in a stacked carousel, and a signature pad has Clear.

### Steps

- A redesigned consent screen: the steps as a short timed journey, calmer copy and Toden's mark.
- The country and the ID are picked on one step. Proof of address and the business country of registration share one country row, with "Registered in" as its caption.
- Proof of address: pick the kind of document and see what counts, with accepted documents in a sheet.
- Every select is a floating bottom sheet on phones, with one header style for every sheet.
- The phone field offers only the workflow's dial-code countries.
- The liveness instruction eases between prompts. The selfie is chosen from the live run, front-on.
- Smaller fixes: the money error sits under the amount, the address check button reads "Continue with automatic checks", and the retired BVN Premium is never offered.

## 4.0.0

The first release as `@toden/react`. The version moves to 4.0.0 because everyone upgrading changes their install and imports, and because two capture defaults change.

**Deploy note for Toden:** ship the matching server release first. Business documents sent one per group, address book reuse and `sessionId` on `/contact/send` need it.

### Upgrading from `@myazahq/kyc-sdk-react`

- Remove `@myazahq/kyc-sdk-react` and install `@toden/react`, then change your imports (`@toden/react` and `@toden/react/styles.css`). The API is unchanged, and the deprecated aliases from 3.8.0 still work. `@myazahq/kyc-sdk-react` receives no further releases.
- The document review screen is now off unless a workflow (or the `documentReview` prop) turns it on. Uploaded photos are still always reviewed.
- A document is captured only once all four of its corners are in view. The photo that used to be taken after 6 seconds anyway is gone.

### OTP settings from the session

- The contact step sends `sessionId` on `/contact/send`, so the server reads the code length and attempts from the workflow the attempt is pinned to, and sizes the code field from the `codeLength` it returns.

### Document review and audio

- `documentReview` (default off): `true` shows the review screen after a document scan. Uploaded photos always get the review, and so does a scan that failed to upload or that the capture check could not read.
- `livenessAudio` (default off): records sound on the liveness recording. The consent screen does not mention it. The browser asks for the microphone before the camera opens. A refusal gives a video without sound.
- `documentAudio` (default off): records sound on the document capture video. The consent screen does not mention it. The browser asks for the microphone before the camera opens. A refusal gives a video without sound. In an iframe, allow it with `allow="camera; microphone"`.

### Liveness lighting judged on the face

- The liveness step no longer tells a well-lit person to move to a brighter area because the room behind them is dark. The light check now measures the skin in the middle of the face (forehead to upper lip, inside the cheeks), so a dark wall, a dark room, hair or a beard no longer count against it. With no face in view it still judges the whole frame, so a room too dark to find a face in still gets the warning.

### Business documents, one group at a time

- The business documents step groups what the organisation asks for (legal presence, company details, ownership structure, authority to represent the business, address, financial, tax, licences and permits). The applicant uploads one document per group, one group at a time, instead of facing a slot for every document.
- The applicant never says which document they uploaded: the group lists the documents it accepts, and the server recognises which one it is from its text. Uploads are sent as `{ group, mediaId }`.
- Each accepted document shows how recent it must be ("From the last 3 months") when the workflow sets a validity window. The date is checked after submission.
- A new screen: the groups are a vertical carousel. The open group's card is in front, the next group's card is tucked behind it at the top (showing its title and what it will ask for) and the previous group's card behind it at the bottom (its file, or Skipped, with Change to reopen it); a thin edge beyond each shows there are more groups that way. Continue brings the next card down into the middle; Back brings the previous one up. The open card shows its position ("2 of 5"), the documents the group accepts with how recent each must be on its own line, and a tall upload area that is itself the control: press it to choose a file or drop one on it (there is no separate Choose or Take a photo button, so Continue is the only primary button). Once uploaded, a card shows the file with Replace and Remove. A new upload replaces the group's earlier one.
- The button reads Next on every group but the last and Continue on the last; an optional group with nothing uploaded reads Skip.
- A finished group keeps its number, with a small tick on it, so the count stays visible. A file name that is a random id (as phone cameras often give) shows as Uploaded instead.
- An optional group can be skipped. Back steps through the groups before leaving the step.
- A refused submission (`missing_documents`) names the missing groups when the server sends `missingGroups`.
- Needs the matching server release, which accepts one document per group.

### The Toden address book

- When the organisation has it on, the address flow opens with a choice: use an address the person saved with Toden (an email, a six-digit code, then a pick) or enter one. A picked address skips the map, the entrance photo and the review, and is sent as `addressBookReuse` instead of a pin.
- A flow with a presence check lists only saved addresses whose presence was confirmed in the last six months, and says why others are missing.
- If the server refuses the picked address (the code expired or the address can no longer be used), the flow returns to the address book step instead of ending on an error.
- The review step offers an unticked box to save the confirmed address to the person's own Toden address book, with the directions and the entrance photo each included only if they choose.
- Never offered on business verifications.

### Scoped business workflows

- A business workflow with the address, questionnaire or contact scope now runs that scope's own steps. It never opens the business application (company search, registry lookup, key people, documents or the applicant's own check).
- Those screens name the business: the welcome screen, its list of steps, the email and phone code steps, proof of address, the address search, pin and review, the questionnaire and the success screen. A workflow's own wording for the person's version of a text still applies to the business version.
- A business workflow with a face check scope is refused with a clear error and never opens the camera. `onError` receives `invalid_workflow`.
- A submission the server refuses with `entity_type_mismatch` (the reference names a person on a business workflow, or the reverse) is reported as `invalid_workflow` with a clear message, not as something to retry.
- Fixed: Back on a questionnaire-only workflow went to the selfie step; it now goes to the contact codes, or the welcome screen.
- The text editor list shows the business application's texts on unscoped business workflows only, and the proof of address texts on business address checks too.

### Document capture

- A document is photographed only when all four of its corners are inside the visible frame, with a little room past each one. People were lining passports up against the bottom of the screen and cutting the machine-readable zone in half, which made it harder to read.
- The saved photo keeps that room: it is cropped to the corners plus 4% of the frame on every side.
- The capture button stays disabled until the corners are in view, and the hint says what to do: place the ID inside the frame, fit all four corners inside it, or move back a little. If the device cannot run the corner detector, the button works as before.
- The timed fallback that took a photo after 6 seconds without the corners is gone.
- Fixed: the framing hint said "Move back" whenever a card was found.

## 3.8.0

The entry point is now `Verification`, and the flow carries the Toden brand. The package name is unchanged.

**Deploy note for Toden:** this version calls the verification API under `/api/v1`. Production and Sandbox both serve it.

### New names

- The entry points are `Verification`, `useVerification`, `HostedVerification` and `VerificationConfig`.
- `KYC`-prefixed names are now `Verification`-prefixed: `VerificationError`, `VerificationSubmission`, `VerificationResult`, `VerificationStep`, `VerificationAppearance`, `VerificationProvider`.
- CSS hooks follow: `verification-root` and `--verification-success`.

Every earlier name still works as a deprecated alias (`MyazaKYC`, `useMyazaKYC`, `MyazaKYCHosted`, `KYCError` and the rest). Existing code needs no change.

Error objects keep their earlier `name` strings (`KYCError`, `KYCApiError`), so code that matches on them is unaffected.

### Brand

- The flow says Toden where it said Myaza: the footer logo, the consent notice (which now links to toden.co/legal) and the default wording.
- New default colours: a neutral grey scale in place of the purple-tinted one. Colours set through `appearance` or a workflow are unchanged.
- Headings, and text at 16px and up, are set in Bricolage Grotesque. Smaller text and anything typed into a field is Geist; the SDK names that family and your page supplies it, with the system font as the fallback. An organisation's own font still replaces both.

### API address

The SDK calls the verification API under `/api/v1` (for example `/api/v1/verify`). The earlier `/api/kyc` addresses keep working on the server, so older versions of the SDK are unaffected. If you proxy or allowlist SDK traffic by path, add `/api/v1`.

### Fixes

- The dark header uses the same surface colour as the cards. It was a pale purple band.

## 3.7.0

"Continue on your phone" is now tied to the verification this device started.

**Deploy note for Myaza:** needs a server that accepts `parentSessionId` on `POST /api/kyc/session` and `config` on `POST /api/kyc/session/start`. Production has both.

### The phone continues the same verification

When someone chooses to continue on their phone, the SDK now tells the server which verification the phone belongs to. Before, the phone's session stood on its own.

What this changes for the people verifying:

- The phone walks the flow the server holds for that verification. With a workflow that is the published workflow, not the browser's copy of it.
- A retry after a dropped connection finds the phone's existing session. It no longer creates a second one.
- A business flow that verifies the applicant can now be continued on a phone from an embedded mount. The server used to refuse it.
- The phone's link expires no later than the verification it belongs to.

The SDK starts the verification before it asks for the phone's link, so the QR code can take a moment longer to appear on a slow connection. If the verification cannot be started, the QR screen shows an error with Try again.

**One thing to know:** the phone no longer receives `userData` from the mount, so a name passed as a prefill is not filled in on the phone. Your user reference (`userId`) is kept, and the result is still linked to your user.

### Leaving the QR screen is safe

"Verify on this device instead" and closing the QR screen now wait for the server to take the phone's link back. The button shows "Switching…" while it does.

- If the phone already has the link open, the SDK says so and stays on the QR screen.
- If the server does not answer, the SDK asks the person to try again. It does not carry on with two devices both able to submit.
- If the link could not be created at all, there is nothing to take back and the person can continue on this device straight away.

The same applies to "Stay on this device" in the sheet shown on a phone.

New texts you can override under `texts`: `handoff.leaving`, `handoff.leave.unresolved`, `handoff.leave.inUse.phone`, `handoff.leave.inUse.otherDevice`, `handoff.leave.serverError`, `handoff.leave.refused` and `handoff.leave.offline`. The default for `handoff.linkFailed.description` changed.

### Preview mode no longer takes keyboard focus

With `previewMode`, the dialog no longer moves focus into itself when it opens or traps it there. A page that shows the SDK beside its own form keeps the caret where the person was typing. Real flows are unchanged.

No change to your code.

## 3.6.0

A full-screen liveness camera, signing on screen, and no selfie review by default.

**Deploy note for Myaza:** drawn signatures need a server with the signature upload route. The face tracking files are tried on the server first and fall back to the public CDN when the server does not serve them.

### The liveness camera is full screen

While the liveness camera is live it now takes the whole dialog, on desktop as well as on a phone. The camera fills the dialog, sharp inside a tall window for the face and blurred around it, with the instruction above the window and "Step 1 of 3" below. Back and close are drawn over the camera, and close stays hidden under `disableClose`. A line around the window shows progress, and the face is now judged against the window rather than the whole frame.

Where the browser cannot blur, the person prefers more contrast or less transparency, or the device cannot keep up, the surround is a plain tint instead. Phones that support it give a short buzz as each step passes.

No change to your code.

### No selfie review unless you ask for one

**This changes existing integrations.** After the liveness capture the SDK used to show the selfie with Retake and Continue. It now hands straight on to the next step. A liveness selfie is evidence, not a portrait, and the capture already waits for a face that is in the window and still.

Switch the review back on with `selfieReview={true}`, or with the switch on the workflow's Presence Intelligence step. On a biometric workflow its own setting wins. A selfie that fails to upload still shows the review, which is where the retry is.

### Going back to a finished liveness step

Going back to the liveness step after the selfie is taken now shows "Selfie already taken" with the photo and Continue. There is no Retake, so the check runs once per session.

### Sign a supporting document on screen

A supporting document in a workflow can now be signed on screen. The workflow sets `capture` on the document: `upload` (the default, as before), `draw` (a signature drawn on screen) or `draw_or_upload` (either). The person signs in a box with Clear and an Expand button for more room, and "Use this signature" stays disabled until there is real ink. With `draw_or_upload` they can switch to "Upload a photo of your signature instead".

After saving, the card shows the signature with an Edit action that reopens the box with the signature in it. A session picked up later shows a mark that it was signed, not the drawing itself.

Existing workflows are unchanged: a document with no `capture` is uploaded as before. The server must be on a version that accepts drawn signatures.

### Face tracking files load from the Myaza server

The liveness step downloads its face tracking files when it opens. They came from a public CDN only, with no version pinned, so a slow CDN meant the camera never started. They are now tried in order: your own host at `<assetsBasePath>/face-mesh/` when `assetsBasePath` is set, then the Myaza server, then the CDN pinned to one version. A source that fails or times out is skipped.

If you set `assetsBasePath` only for the gesture pictures, the SDK now asks your host for `face-mesh/face_mesh.js` first and moves on when it is not there. Under a Content Security Policy, allow the Myaza server in `script-src` and `connect-src`, or the SDK falls back to the CDN.

### The flash check tells the server when each colour came on

The submission now carries the time each flash colour came on, measured from the start of the recording, so the server's own check of the recording looks in the right place. Where the browser allows it (Chrome on Android and some webcams, not Safari), exposure and white balance are held still for the sequence. No change to your code, and an older server ignores the new field.

### The hosted map gets longer to load

The SDK waited 8 seconds for the hosted map before falling back to the built-in one. It now waits 20 seconds, which a slow connection needs.

### New texts

`presence.camera.secure`, `presence.camera.stepCount`, `presence.review.captured`, `presence.review.saving`, `presence.review.doneTitle`, `presence.review.doneDescription`, the `supportingDocuments.signature.*` group, `supportingDocuments.error.signatureEmpty` and `supportingDocuments.error.signatureFailed`.

## 3.5.0

A screen for a cancelled verification, and a device ID on uploads.

**Deploy note for Myaza:** this version sends a new `X-Myaza-Device-Id` header on uploads. The server must allow that header before this version is used against it, or the browser refuses every upload.

### A screen for a cancelled verification

An organisation or Myaza support can now cancel a verification session midway. When the server says a session is cancelled (on start, on a progress save, on submission, or in the result check), the flow stops on a screen reading "This verification was cancelled", with the server's message and a Close button. There is no Try again or Go back: the session cannot continue until it is reopened from the dashboard. `onError` fires once with the new code `session_cancelled`.

A failed session start used to be ignored so the flow could carry on. A cancelled session is the one exception: the flow now stops instead of walking the person through steps the server will refuse.

On a hosted link, the screen also appears when the person reopens a link they already finished and the application was cancelled afterwards, instead of a generic error.

### Device ID on uploads

When the workflow's Device Intelligence is on, every upload now carries the same per-install device ID the submission's fingerprint carries, so the server can tell when one session's captures came from more than one device. The fingerprint also gains a small entropy block (an audio render hash and a check for a fixed list of fonts). Nothing is collected when Device Intelligence is off.

## 3.4.1

A way back after a refused submission.

### Go back after a refused submission

When the server refused a submission, the error screen offered only Close, even when its message asked the person to fix something earlier in the flow. It now also offers Go back, which returns to the step that can fix the refusal: company documents, company details, key people, supporting documents, questionnaire, proof of address, address, or the photo a refused upload names. When the refusal doesn't point at one step, Go back returns to the step before submission. Coming back to the end submits again. Refusals that going back can't fix (not enough credits, an invalid API key) still show Close alone.

The button reads "Go back". You can change it with the `result.error.goBackButton` text.

## 3.4.0

The progress bar becomes the default indicator, plus fixes on the address confirmation screens.

### The progress bar is now the default indicator

A workflow or config that doesn't choose a progress indicator now shows the thin bar on the header's bottom edge instead of the numbered step circles. To keep the circles, set `progressStyle: 'steps'` (or choose Steps in the workflow builder). Workflows that already chose a style are unchanged.

### "Edit" keeps clear of the entrance photo on the address review

On the "Confirm your address" card, the "Edit" link sat right against the entrance photo that hangs over the card. When a photo is there, "Edit" now sits under the address instead; without one it stays where it was.

### The address intro button now reads "Continue"

The button on the "Let's confirm your address" screen said "Got it, let's go". Google Play's guidance for the disclosure shown before a background location request asks for a clear accept button rather than a vague "Got it", and a reviewer can treat this screen as that disclosure. The default is now "Continue". If you set your own text for `address.intro.start`, nothing changes for you.

## 3.3.0

Passive Liveness, customisable texts, the organisation's own footer logo, silent capture and a bright screen during liveness.

These features need the Myaza server release of 2026-09-28. Against an older server the flow still completes: the new settings are simply ignored, and silent frames are refused at upload and left out.

### Passive Liveness, and a head turn in every 3D Active Motion run

`livenessMode: 'passive'` asks the person to hold still for a moment while the SDK records a short clip and takes the selfie. There are no prompts: Myaza's liveness model decides from the capture. 3D Active Motion now always includes a head turn among its prompts, and the SDK reports the prompts it ran with the submission.

### Customisable texts

A workflow can reword the main text of each screen (titles, descriptions, checklists, labels and buttons) through its `texts` setting. Errors, legal lines and anything with a value filled in keep the SDK's own wording. The older copy fields (`consent`, `success`, `questionnaire`) still take priority over `texts` for the same line. The new `@myazahq/kyc-sdk-react/texts` entry exports the catalogue (`TEXT_GROUPS`, `DEFAULT_TEXTS`, `resolveText`) for editors.

### The organisation's own footer logo

When a workflow uses custom trust branding, its logo replaces the Myaza mark in the footer, with a separate logo on dark flows when one is set. The consent notice then names Myaza Trust as the processor for the organisation, since Myaza still processes the applicant's data.

### Silent capture

When the document camera faces the person (a laptop webcam), the SDK takes up to three unposed frames of them, one per side, so a reviewer can see who was holding the ID. A phone's rear camera takes none. It is on by default; a workflow turns it off with `silentCapture: false`.

### A bright screen during liveness

While the liveness camera is on, the flow shows its light theme so the screen lights the face, then restores the theme afterwards. The flash check's baseline between colours is now black. A workflow turns this off with `livenessBrightScreen: false`.

### Liveness is reported more honestly

A flash sequence that could not be measured no longer counts as passed, and a liveness recording that fails to upload is reported with its reason instead of silently missing.

### Selfie guidance

The selfie primer asks for a bright spot with no glare and an uncovered face (glasses off), and no longer states a duration.

### Fixes

A resumed KYB application replays the committed application. The consent screen discloses supporting documents the flow may ask for. The driver's licence is drawn as an ID card again, and the Privacy Policy link text is restored.

### No presence promise in a browser flow

The success screen, the returning applicant's completed screen and the address primer no longer tell the applicant an address presence check is running. Only the mobile SDKs can report presence, so a browser flow (a hosted link or a web embed) can never collect evidence, and the server now starts no watch for one. The builder preview still shows these screens, since there the web SDK stands in for the mobile flow. In the preview, the primer now describes background monitoring unless the workflow turns it off, matching its new default.

## 3.2.1

The CommonJS build loads again, and a multi-region workflow keeps its ID types.

### The CJS build no longer resolves to zero icons

`@hugeicons/core-free-icons` declares `"type": "module"` at its root while
pointing `require` at `dist/cjs/index.js`, and ships no `package.json` marking
that directory CommonJS. Node parses its CJS entry as ESM: on Node 20 and 22 the
require throws `exports is not defined in ES module scope`, and on Node 24 it
resolves silently to an object with ZERO keys, so every icon renders as nothing.
Left external, this SDK's CJS build inherited that. It is now bundled, so the
icon path data tree-shakes to the glyphs we draw and no consumer ever requires
the broken package.

### A consumer's `idTypes` prop can no longer narrow a multi-region flow

Such a flow declares its offering inside `countries[]`, where a country pinning
nothing already means "every granted ID for that country", and leaves the
top-level list unset. The merge read that unset value as "the flow did not
define it" and kept the prop, which the config context then falls back to for any
country pinning none of its own, so a hardcoded `['bvn','nin','passport']`
reduced a 58-country flow to three Nigerian types, on every country. The prop is
now dropped at the merge, so a flow that sets its OWN top-level list still wins
and single-country flows are unchanged.

### Retake draws a circular arrow, not a rotating hand

Lucide's `RotateCcw` is a circular arrow; Hugeicons reuses the name for a hand
rotating an object, so every Retake and retry control drew a hand. The fourth
name collision in this set found by comparing path data rather than names.

## 3.2.0

### Dark mode: the card surface is not the border's colour

`--secondary` and `--border` were both `#302D53` in dark, so anything bordered
ON a card drew its edge in the card's own colour and vanished: the
supporting-documents dropzone lost its dashed outline and the divider above it
disappeared. The card now takes `#0F0C2E`, the surface the React Native and
Flutter SDKs already use against that same border, so the three agree.

### The back control draws a long arrow

Hugeicons' `MoveLeft` is a move affordance (an arrow trailing a dot) and its
longest true left arrow spans 13.5 of the 24-unit viewBox against Lucide's 20,
so the glyph is drawn locally in `components/icons/glyphs.ts`: the one
deliberate exception to drawing everything from the set.

### The fullscreen toggle draws a real expand icon

`Maximize2`/`Minimize2` resolve to pinch-gesture glyphs in this set. They now
take `Expand` and `Collapse`, the glyphs the dashboard draws.

### One icon set across the product

The SDK now draws Hugeicons Stroke Rounded, the set the dashboard already moved
to, so the product no longer renders two icon languages at two stroke weights.

Every icon comes through `src/components/icons/`, which wraps `HugeiconsIcon` at
a 1.6 stroke in `currentColor`, decorative unless the caller passes an accessible
name. Each is exported under the name Lucide gave it, so call sites keep their
intent-led names and the Flutter SDK stays in lockstep by NAME rather than by
glyph. Where the dashboard had already chosen a glyph for a name, that exact
choice is repeated rather than re-picked.

Nothing in the public API changes and an existing integration needs no code edit.

- `lucide-react` is no longer a dependency, and a guard test fails the build on
  an import of it.
- The size default stays 24, since every call site here was written against it
  and almost all size the glyph with a class, which wins either way.

## 3.1.0

### Supporting documents

A new step collects the artefacts an organisation holds **on file** (a NIN slip,
a signed mandate, a bank letter), as opposed to the identity evidence the
verification is decided on. It sits after the identity checks and before proof of
address, because the documents are resolved against the ID the person actually
verified with.

There is no catalogue. The organisation names each document it asks for, so the
SDK renders the title and guidance the workflow sent rather than captioning a key
it recognises. A document with no title is not asked for at all.

Entirely workflow-driven (`supportingDocuments` on the resolved config), so no
props change and an existing integration needs no code edit to receive it.

- One card per requested document, naming **what the document is being taken
  for**: the values the server will read off it appear as chips under the
  guidance, so a slot says more than a noun.
- Per-document **ID scoping**. A document scoped to `NG/nin` is never demanded of
  a passport holder, which is what stops the step being a dead end.
- **`alwaysAsk`** shows the slot to everyone while the scope decides only who
  must provide one, for an organisation that will take a document from anybody
  who has it.
- Where nothing is required, Continue reads **Skip**: pressing on is a deliberate
  choice to add nothing.

### Fixes

- An address flow that verifies by document alone no longer opens a map, and its
  consent notice no longer promises one it never shows.
- A flow with nothing to capture is no longer offered a phone handoff.
- Choosing to verify on this device now gives the handoff session back instead of
  leaving it open.

## 3.0.0

### Face re-authentication has one entry point (breaking)

`MyazaBiometricAuth` and its `MyazaBiometricAuthProps` type are **removed** from
the package's exports.

Face re-authentication now runs through the ordinary entry point. Mount
`<MyazaKYC/>` with a workflow whose scope is `biometric-authentication`, and the
flow parks on the real liveness step and submits to `/verify` under that scope's
marker ID type, exactly as every other scoped workflow does:

```tsx
<MyazaKYC
  apiKey={apiKey}
  workflowId="wf_…"     // a workflow scoped to biometric-authentication
  userId={userId}       // the enrolled entity's reference
  onResult={handleResult}
  onError={handleError}
/>
```

If you imported `MyazaBiometricAuth`, replace it with the mount above. Nothing
else changes: the same check runs, against the same enrolment reference, and
returns the same verdict.

**Why it went rather than being deprecated.** A second component meant two code
paths for one behaviour, and that is how the two drift: a fix or a copy change
lands in one and not the other. Keeping a deprecated shim would have preserved
exactly the duplication the change exists to remove. Nobody had integrated the
component, so an outright removal costs less than a shim nobody needs.

The `/api/kyc/biometric/*` endpoints are unaffected and remain available for
direct server-to-server integration. No SDK calls them.

### Version alignment

The web, React Native and Flutter SDKs now all carry **3.0.0** for the same
release, so a given version number means the same generation of the product on
every platform.
