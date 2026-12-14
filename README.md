# @toden/react

React component library for Toden — drop-in identity verification (ID capture, document scan, and active liveness) that talks to the Toden API.

> **Entry points.** Use `Verification`, `useVerification` and `VerificationError`. The names from before 3.8.0 still work, so an existing integration needs no change.

## Installation

```bash
pnpm add @toden/react
```

```bash
yarn add @toden/react
```

```bash
npm install @toden/react
```

## Usage

`<Verification />` renders a "Verify Identity" button plus the full modal flow. The trigger is a real `<button>` — pass `children` to relabel it, `className` to restyle it, or any other button attribute (`disabled`, `type`, `aria-*`, …). See [Trigger button](#trigger-button). Import the bundled stylesheet once, anywhere in your app.

### Recommended — mount a workflow

Build the flow once in the Toden dashboard as a **workflow**, then mount it by id. The country, ID types, capture steps, add-ons, branding and copy all come from the workflow, so changing the flow is a re-publish in the dashboard rather than a redeploy. See [Workflows](#workflows).

```tsx
"use client";

import { Verification } from "@toden/react";
import "@toden/react/styles.css";

export default function VerifyButton() {
	return (
		<Verification
			apiKey='pk_live_xxx'
			workflowId='wf_AbC123dEf456'
			// Runtime data — a workflow is a shared template and cannot carry any of it.
			userId='usr_123'
			userData={{ firstName: "Jane", lastName: "Doe" }}
			metadata={{ orderId: "ord_456" }}
			onSubmit={(submission) => console.log("Submitted!", submission.verificationId)}
			onError={(err) => console.error("SDK error:", err)}
			onClose={() => console.log("Modal closed")}
		/>
	);
}
```

**`userData` is worth passing.** It is the name you believe the user has, and it is compared against the name read off their document — that comparison is what produces `dataMatch` on the verification. It cannot live on the workflow: `userId`, `userData` and `metadata` are per-user runtime values, and a workflow is a template shared by every visitor, so these stay in code even when everything else moves to the dashboard.

### Or configure everything in code

Skip the workflow and pass the flow's shape as props. Useful for a quick start or a single fixed flow; anything you'd change later means a redeploy.

```tsx
"use client";

import { Verification } from "@toden/react";
import "@toden/react/styles.css";

export default function VerifyButton() {
	return (
		<Verification
			apiKey='pk_live_xxx'
			country='NG'
			idTypes={["passport", "drivers-license", "bvn", "nin", "pvc"]}
			userData={{ firstName: "Jane", lastName: "Doe" }}
			enableSelfie={true}
			enableDocumentCapture={true}
			enableLiveness={true}
			showThemeToggle={true}
			appearance={{
				primaryColor: "#5645F5",
				companyName: "Toden",
				logo: "default",
				theme: "dark",
			}}
			consent={{
				title: "Welcome, {firstName}",
				description: "A quick check to confirm it's really you.",
			}}
			success={{
				title: "You're all set, {firstName}!",
				description: "We'll email you once your verification is reviewed.",
			}}
			userId='usr_123'
			metadata={{ orderId: "ord_456" }}
			onStart={() => console.log("KYC started")}
			onStepChange={(step) => console.log("Step:", step)}
			onSubmit={(submission) => {
				// Fires as soon as the server accepts the request.
				// submission.status is always 'pending' — the result arrives later via
				// webhook to your backend (or poll GET /api/v1/status/:id).
				console.log("Submitted!", submission.verificationId);
			}}
			onClose={() => console.log("Modal closed")}
			onError={(err) => console.error("SDK error:", err)}
		/>
	);
}
```

## Props

| Prop                    | Type                                      | Default             | Description                                                                                                          |
| ----------------------- | ----------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `apiKey`                | `string`                                  | —                   | **Required.** Sent as `Authorization: Bearer`. The **environment is derived from the key prefix** (`pk_test_…` → sandbox, `pk_live_…` → production); an unrecognized prefix throws. |
| `country`               | `string` (ISO-2)                          | —                   | Country whose ID types are offered. **Required unless `workflowId` is set** (the workflow carries its own country). Any ISO-2 code works — `'NG' \| 'GH' \| 'KE' \| 'ZA' \| 'CI'` keep autocomplete and client-side format validation; every other country renders its ID types from the server. See [Country coverage](#country-coverage). |
| `workflowId`            | `string` (`wf_…`)                         | —                   | Run a **published Workflow** built in the dashboard. Workflow config wins over overlapping props. See [Workflows](#workflows). |
| `lockCountry`           | `boolean`                                 | `false`             | With `country`, on a workflow that offers several countries: fix the flow to that country, with no country picker. Ignored when no `country` is passed or the workflow does not offer it (4.4.0 and later). |
| `countries`             | `Array<{ country, idTypes? }>`            | —                   | Multi-region flows — more than one entry opens with a country-select step. Usually supplied by a workflow.            |
| `idTypes`               | `IdType[]`                                | all allowed for org | Subset of ID types to offer; must be valid for `country`.                                                            |
| `userId`                | `string`                                  | —                   | **Your** reference for the person being verified. Not matched during verification — it correlates repeat checks of the same user onto one identity so results map back to your record. Prefer this over putting a user id in `metadata`. |
| `userData`              | `{ firstName?, lastName?, dateOfBirth?, email? }` | —            | Pre-fills the user's details. `email` is never asked for in the flow: pass it when you hold it, so your organisation can have the applicant emailed about a decision. |
| `enableSelfie`          | `boolean`                                 | `true`              | Capture a selfie during liveness.                                                                                    |
| `enableDocumentCapture` | `boolean`                                 | `true`              | Enable the document-scan step for document IDs.                                                                      |
| `allowDocumentUpload`   | `boolean`                                 | `true`              | Allow picking a document photo from the device (gallery / drag-and-drop) as an alternative to the camera. `false` hides every "upload instead" affordance (it's still offered on the camera-permission-denied screen as an escape hatch). |
| `allowDocumentScan`     | `boolean`                                 | `true`              | Allow scanning the document live with the camera. `false` makes document capture upload only: the camera never opens and the user uploads a photo of each side instead. At least one of `allowDocumentScan` and `allowDocumentUpload` must stay on; if both are `false`, the camera stays on. |
| `enableLiveness`        | `boolean`                                 | `true`              | Run the liveness challenge step. The server can still disable it per ID type.                                        |
| `livenessMode`          | `'gestures' \| 'flash' \| 'both'`         | `'gestures'`        | How liveness is proven. See [Liveness modes](#liveness-modes).                                                       |
| `flashSequenceLength`   | `number` (2–5)                            | `4`                 | Number of colours in the flash sequence, for `'flash'` / `'both'`.                                                   |
| `livenessBrightScreen`  | `boolean`                                 | `true`              | While the selfie camera is on, show the flow in its light theme so the screen lights the face. See [Liveness modes](#liveness-modes). |
| `livenessGestureGuide`  | `boolean`                                 | `true`              | On the liveness camera, a face icon pops up in the window, acts out the gesture being asked for once, then goes, coming back only if the person stops responding. The instruction is shown in words either way. Usually set with the workflow builder's "Show each gesture" switch. |
| `selfieReview`         | `boolean`                                 | `false`             | Show the selfie with Retake and Continue after the liveness capture. Off by default: the capture hands straight on to the next step. A failed upload still shows it. |
| `voiceGuidance`         | `boolean \| { enabled?, language?, voice?, localVoice?, localVoiceNeighbours? }` | `true`           | Spoken liveness instructions (accessibility, TTS **output** — no microphone). `false` mutes it; pass `{ language: 'fr-FR' }` to set the language, or `{ voice: 'lyra' }` for a Toden voice. Overrides the workflow's setting key by key. See [Voice guidance](#voice-guidance). |
| `emailVerification`     | `EmailVerificationConfig`                 | off                 | Email OTP step after consent. See [Optional steps](#optional-steps).                                                 |
| `phoneVerification`     | `PhoneVerificationConfig`                 | off                 | Phone OTP step (SMS or WhatsApp). See [Optional steps](#optional-steps).                                             |
| `proofOfAddress`        | `ProofOfAddressConfig`                    | off                 | Proof-of-address upload after capture. See [Optional steps](#optional-steps).                                        |
| `questionnaire`         | `QuestionnaireConfig`                     | off                 | Compliance questions before submission. See [Optional steps](#optional-steps).                                       |
| `nfc`                   | `NfcConfig`                               | off                 | eMRTD chip read. **Mobile SDKs only** — see [Optional steps](#optional-steps).                                       |
| `deviceIntelligence`    | `boolean`                                 | `true`              | Device + IP fraud analysis (multi-accounting, emulator, datacenter IP, velocity). **Billed per verification**; `false` disables the analysis, its charge, and the SDK's fingerprint collection. |
| `showThemeToggle`       | `boolean`                                 | `true`              | Show a light/dark toggle inside the modal. When `false` the flow stays on `appearance.theme`.                         |
| `fullScreen`            | `boolean`                                 | `false`             | Force the fullscreen layout on every device (desktop drops the centered modal). Mobile is always fullscreen.          |
| `disableClose`          | `boolean`                                 | `false`             | Hide the X and block **all** user dismissal (backdrop, Escape, swipe-down). The flow can then only be closed via `useVerification().close()`. The terminal "Submitted" step is already non-dismissible regardless. |
| `requireMobileDevice`   | `boolean`                                 | `false`             | Refuse to run on desktop. Confirmed via hardware signals (GPU renderer, motion sensor, touch) — never viewport width, so responsive-mode desktops are rejected too. Desktop visitors get the handoff QR screen without the "continue on this device" option. The server re-checks and rejects with `mobile_device_required`. |
| `assetsBasePath`        | `string`                                  | none                | Your own copy of the liveness face tracking files. When set, they are tried at `<assetsBasePath>/face-mesh/` first, before the Toden server and the public CDN. Liveness gestures are asked for in words and need no files. |
| `deviceHandoff`         | `boolean`                                 | `true`              | On desktop, show a "continue on your phone" screen (QR + copyable link) before the flow starts: handy when the computer has no webcam. The user can still choose to continue on the current device, and when they finish on their phone the desktop completes automatically. The phone continues the same verification this device started: it walks the flow the server holds for it, and leaving the QR screen waits for the server to take the phone's link back. With it on, the ID, proof of address, company and supporting document steps on a computer also offer "Use your phone instead", which hands just that step to the phone and carries on here. Set `false` to disable both. Has no effect on mobile/touch devices. Skipped when nothing in the flow needs a camera, for example upload-only document capture (`allowDocumentScan: false`) with liveness off. |
| `appearance`            | `VerificationAppearance`                           | brand defaults      | Brand & theme the modal — colors, logo, light/dark. See [Appearance & theming](#appearance--theming).                |
| `consent`               | `VerificationConsentContent`                       | built-in copy       | Override the consent/welcome screen `title` and `description`. See [Consent screen copy](#consent-screen-copy).      |
| `success`               | `VerificationSuccessContent`                       | built-in copy       | Override the success/submitted screen `title` and `description`. See [Success screen copy](#success-screen-copy).    |
| `metadata`              | `Record<string, string>`                  | —                   | Forwarded with every verify request.                                                                                 |
| `onStart`               | `() => void`                              | —                   | Called when the flow opens.                                                                                          |
| `onStepChange`          | `(step: VerificationStep) => void`                 | —                   | Called on each step transition.                                                                                      |
| `onSubmit`              | `(submission: VerificationSubmission) => void`     | —                   | Called when the server accepts the verification. `status` is always `'pending'`.                                     |
| `onError`               | `(error: VerificationError) => void`               | —                   | Called for **technical** errors only. Receives a typed [`VerificationError`](#robustness--error-handling) (a real `Error` with a `code`). Verification outcomes never come through here. |
| `onClose`               | `() => void`                              | none                | Called once when the flow closes. Mid-flow the person is asked "Leave verification?" first, so it fires on Leave.   |
| `children`              | `ReactNode`                               | `Verify Identity`   | Trigger button label/content. Defaults to `Verify with {companyName}` when `companyName` is set, else `Verify Identity`. |
| `className`             | `string`                                  | —                   | Trigger button classes. Merged via `tailwind-merge`, so your classes override the built-in styling.                  |
| _other button attrs_    | `ButtonHTMLAttributes`                    | —                   | Any standard `<button>` attribute (`disabled`, `type`, `aria-*`, `style`, …) is forwarded. `onClick` is reserved by the SDK. |

## Environment

There is **no `environment` prop** — the SDK derives the environment (and the
base URL) from the API key prefix, which is the single source of truth:

| Key prefix | Environment | Base URL |
|---|---|---|
| `pk_test_…` / `sk_test_…` | sandbox | `https://sandbox-api.toden.co` |
| `pk_live_…` / `sk_live_…` | production | `https://api.toden.co` |

An unrecognized or malformed key throws at setup (it never silently defaults).

## Workflows

The recommended integration (see [Usage](#usage)): build the flow in the Toden
dashboard and reference it by id —

```tsx
<Verification apiKey="pk_live_xxx" workflowId="wf_abc123" userId="usr_123" />
```

The SDK fetches the published workflow and uses it as the source of truth:

- **Workflow config wins** over any overlapping prop — country, ID types, step
  toggles, appearance, copy. Set them in the builder, not in code.
- **Runtime data always comes from your code**: `userId`, `userData`,
  `metadata`, and every callback.
- `country` becomes optional, because the workflow carries it.
- On a workflow that offers several countries, `country` sets the country for this person: when the workflow offers it, the country picker opens on it, ahead of the workflow's own country and the visitor's location. Add `lockCountry` to remove the picker. A country the workflow does not offer is ignored, and on a single-country workflow `country` changes nothing.
- The same choice follows the person: a phone that continues the session from the QR code opens on the same country, and a hosted link names one with `?country=GH` (add `&lockCountry=1` to remove the picker).
- An unknown or unpublished id surfaces as a blocking `invalid_workflow` error
  through `onError` and in the modal — never a silently different flow.

This is the recommended way to drive the optional steps below: compliance teams
change the flow in the dashboard without a redeploy.

## Country coverage

Verification is **not limited to a fixed country list**.

- **Curated countries** — `NG`, `GH`, `KE`, `ZA`, `CI` — ship local ID-type
  definitions, so you get TypeScript autocomplete on `idTypes` and client-side
  ID-number format validation before anything is uploaded.
- **Every other ISO-2 country** works too. Its ID types (passport, driver's
  licence, national ID) come from the server along with their labels and how
  many sides to scan, so the SDK renders pairs it has no local definition for.
  There's no client-side number-format check for these — the server validates.

Which `(country, ID type)` pairs your organization may actually use is enforced
server-side; the picker only ever shows the intersection of your `idTypes` prop
and what your org is granted.

## Optional steps

Steps that are off unless configured. Each is normally switched on in the
dashboard workflow builder (so it rides `workflowId`), but every one can also be
passed directly as a prop.

The flow runs them in this order:

```
consent → email-verification → phone-verification → country-select → id-type
       → id-input / document-capture → nfc → liveness → proof-of-address
       → bank-account → questionnaire → submitted
```

| Prop | Shape | What it adds |
|---|---|---|
| `emailVerification` | `{ enabled?, required?, codeLength?, maxAttempts?, inputStyle? }` | Email OTP right after consent. `required: false` adds a "skip for now". `codeLength` 4–8 (default 6), `maxAttempts` 1–5 (default 3), `inputStyle` `'segmented'` (default) or `'text'`. |
| `phoneVerification` | same, plus `{ channels?, defaultCountry? }` | Phone OTP. `channels` defaults to `['sms']`; add `'whatsapp'` to offer it. `defaultCountry` sets the dial code (falls back to the flow's country). |
| `proofOfAddress` | `{ enabled?, documentTypes?, otherLabel?, maxAgeDays? }` | Upload a utility bill, bank statement, tenancy agreement, or other document. `maxAgeDays` is the recency window the server checks the document date against (default 90). |
| `bankAccount` | `{ enabled?, required?, countries? }` | The account the person (or business) is paid into, checked with the bank against the verified name. Nigeria, Kenya and South Africa (`countries`, all three by default). `required: false` adds "Skip for now". Normally set by the workflow, and served only while bank account verification is on for your organisation. |
| `questionnaire` | `{ enabled?, title?, description?, fields }` | Compliance declarations before submission. Each field has a stable snake_case `key` (also the webhook field name) and a `type`: `text`, `number`, `money`, `select`, `multiselect`, `boolean`, `date`. |
| `nfc` | `{ enabled?, idTypes?, allowSkip? }` | Reads the passport/ID **chip** (eMRTD) for the strongest assurance level. |

> **WhatsApp is the default, and the person can change it.** When the workflow offers WhatsApp (the served `channels`,
> or `countryChannels` for the number's country, list it; Core lists it only when it can route it) and Core serves who
> sends it, the phone step starts on WhatsApp. Under the number one row says "Send the code by WhatsApp" with "Change",
> which opens a sheet of only the channels Core serves. With WhatsApp chosen the main button reads "Send code on
> WhatsApp", and its press is the opt-in: it sends `via: 'whatsapp'` and `consent.whatsappOptIn` (`noticeId`
> `whatsapp_otp_toden_v4` for Toden's WhatsApp sender, or `whatsapp_otp_v4` when Core serves
> `whatsappSender: 'organisation'`; `locale`, `shownAt`, and `fallbackShown`, always false). The text Core records as
> shown is that label. With SMS chosen the button reads "Send code" and sends no consent. The code screen says where the
> code went, with a Change button, and after a WhatsApp code offers "Get it by SMS", which resends the same challenge by
> SMS. Each WhatsApp code needs its own press. The WhatsApp label is Core's own wording and is not customisable.

**`nfc` is mobile-only.** Browsers can't do ISO-DEP, so the web SDK never puts
the chip step in the flow — use the Flutter or React Native SDK for chip reads.
The web SDK only renders the screen inside the dashboard builder's preview,
where it stands in for the mobile UI.

Answers and outcomes for these steps arrive in the verification webhook
(`data.questionnaire`, `data.emailVerification`, `data.phoneVerification`,
`data.proofOfAddress`) — proof of address never changes the pass/fail outcome on
its own.

```tsx
<Verification
  apiKey="pk_live_xxx"
  country="NG"
  phoneVerification={{ enabled: true, channels: ["sms", "whatsapp"] }}
  proofOfAddress={{ enabled: true, documentTypes: ["utility_bill", "bank_statement"] }}
  questionnaire={{
    title: "A few final questions",
    fields: [
      { key: "source_of_funds", label: "Source of funds", type: "select", required: true,
        options: [{ value: "salary", label: "Salary" }, { value: "business", label: "Business income" }] },
      { key: "expected_monthly_volume", label: "Expected monthly volume", type: "money",
        currencies: ["NGN", "USD"] },
    ],
  }}
/>
```

## Liveness modes

`livenessMode` picks how the selfie step proves a real person is present:

| Mode | How it works | Trade-off |
|---|---|---|
| `'gestures'` (default) | Randomized gesture challenges — nod, turn, blink, smile. | Familiar; takes a few seconds of user action. |
| `'flash'` | The screen emits a random colour sequence and the reflection on the face is verified. | Fast, hold-still, and defeats replay and camera-injection attacks. |
| `'both'` | Gestures, then flash. | Strongest; longest. |

`flashSequenceLength` (2–5, default 4) sets how many colours the flash sequence
uses. Longer is harder to spoof and takes slightly longer.

**Bright screen.** While the selfie camera is on, the flow switches to its light
theme (your `appearance` colours, never the `dark` overrides) so the display
lights the person's face, then returns to the theme it was on when the step
ends. The theme toggle is hidden meanwhile, and the switch is instant for
anyone who has asked their device for reduced motion. Browsers cannot change
the screen's brightness, so this is the lever the web has. On by default;
`livenessBrightScreen={false}` (or the workflow switch) turns it off. During a
flash sequence the screen shows black between colours whatever this is set to,
so each colour is measured against a dark baseline.

## Face re-authentication

For a **returning** user who has already been verified, re-confirm it's still
them with a live selfie matched 1:1 against their enrollment reference. No
document, no government-database lookup, no re-KYC.

There is no separate component. Build a workflow whose **scope** is
`biometric-authentication` in the dashboard, then mount the ordinary
`<Verification />` with its `workflowId`:

```tsx
import { Verification } from "@toden/react";
import "@toden/react/styles.css";

<Verification
  apiKey="pk_live_xxx"
  workflowId="wf_xxx"               // a biometric-authentication workflow
  userId="usr_123"                  // who to re-authenticate — the reference you passed at KYC
  onResult={(result) => {
    // result.status — 'approved' | 'declined' | ...
  }}
  onError={(err) => console.error(err.code, err.message)}
>
  Confirm it's you
</Verification>
```

The flow opens on the liveness step, captures the selfie, and submits it like
every other scope. `userId` is required here: the server reads the subject off
the session rather than the submission body, and refuses a re-authentication
that names nobody (`user_reference_required`) or names someone who was never
enrolled (`not_enrolled`).

Where the verdict lands is the workflow's own setting — in the app
(`onResult`), your webhook, or both — as are the selfie-review screen and the
Done button. Everything else is the standard `<Verification />` prop surface above.

> A user must have completed a KYC verification with a selfie before they can be
> re-authenticated. Calling this for someone with no enrollment fires `onError`.

### Calling `/biometric/authenticate` directly with a scoped publishable key

The SDK never calls the standalone face re-authentication routes. With a scoped
publishable key, a `<Verification />` face flow (`biometric-authentication` or
`biometric-enrollment`) will need a biometric user token on its start, which this
release does not send yet, so keep a legacy publishable key for embedded face
flows for now; every other `<Verification />` flow needs no user token. If your page calls
`POST /api/v1/biometric/authenticate` or `GET /api/v1/biometric/status/:externalUserId`
itself with a **scoped** publishable key, each call also needs a short-lived user
token in the `X-Toden-User-Token` header. A legacy publishable key needs none and
ignores the header.

Your server mints the token with a secret key that holds
`user_tokens.biometric.write`, for the user in **its own** signed-in session, never
for a user id the browser sends:

```ts
// Your server, e.g. POST /me/face-token
const me = await currentUser(req); // from your session, not from the request body
const r = await fetch("https://api.toden.co/api/v1/user-tokens/biometric", {
  method: "POST",
  headers: { Authorization: `Bearer ${process.env.TODEN_SECRET_KEY}`, "Content-Type": "application/json" },
  body: JSON.stringify({ externalUserId: me.id, publishableKeyId: process.env.TODEN_PK_ID }),
});
res.json(await r.json()); // { token, externalUserId, purpose: "biometric", expiresAt, maxUses: 5 }
```

In the page, keep the token in memory only (never `localStorage`, a cookie or a
URL), check it is for the user you are acting for, and send it beside the key:

```ts
const minted = await (await fetch("/me/face-token", { method: "POST" })).json();
if (minted.externalUserId !== userId || minted.purpose !== "biometric") throw new Error("user_token_mismatch");
const res = await fetch("https://api.toden.co/api/v1/biometric/authenticate", {
  method: "POST",
  headers: {
    Authorization: "Bearer pk_live_xxx",
    "X-Toden-User-Token": minted.token,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ externalUserId: userId, selfie: selfieMediaId, liveness }),
});
```

Act on the error **code**, never the status alone:

| Answer | What to do |
|---|---|
| 403 `user_token_invalid` | Get one new token from your server and retry once. A retry of the same selfie gets the original verdict. |
| 403 `user_token_required` | Send the header. |
| 403 `scope_not_declared` | The key is limited to workflows and cannot call this route. |
| 429 `too_many_attempts` | Too many face checks for this user. Try again in 15 minutes. |
| 409 `selfie_already_used` | This selfie was already used for another user. Take a new one. |

A token lasts at most 15 minutes and allows 5 calls. None of these refusals is a
401, so they never mean your API key is invalid.

When your server redeems the proof, pass the user it minted for, so a proof for
anyone else is refused:

```ts
await fetch("https://api.toden.co/api/v1/biometric/verify-proof", {
  method: "POST",
  headers: { Authorization: `Bearer ${process.env.TODEN_SECRET_KEY}`, "Content-Type": "application/json" },
  body: JSON.stringify({ token: proof, expectedExternalUserId: me.id }),
});
```

## Trigger button

`<Verification />` renders a real `<button>`. Beyond the config props above it accepts standard button attributes (the props type is exported as `VerificationProps`), so you can treat it like any other button:

```tsx
<Verification
  {...config}
  className="w-full rounded-full bg-black px-6 text-white"
  disabled={!ready}
>
  Start verification
</Verification>
```

- `children` sets the label (falls back to `Verify with {companyName}` / `Verify Identity`).
- `className` is merged through `tailwind-merge`, so your classes win over the defaults.
- `style` is merged on top of the SDK's injected theme variables, so theming still applies.
- `onClick` is **owned by the SDK** (it opens the modal) and can't be overridden. For a fully custom trigger element, use the `useVerification()` hook and wire its `open()` to your own component.

## Appearance & theming

Pass an `appearance` object to brand the flow. Colors are injected as CSS variables **scoped to the SDK** — they never leak into your page's styles. Because the UI is token-driven, setting one color cascades to all of its shades (hover/selected/focus states included).

| Field              | Type                | Description                                                                      |
| ------------------ | ------------------- | -------------------------------------------------------------------------------- |
| `primaryColor`     | `string`            | Brand color — buttons, selected states, focus rings. Defaults to `#5645F5`.      |
| `primaryTextColor` | `string`            | Text/icons rendered on top of `primaryColor` (e.g. button labels).               |
| `accentColor`      | `string`            | Subtle hover/active surfaces.                                                    |
| `backgroundColor`  | `string`            | Modal background.                                                                |
| `surfaceColor`     | `string`            | Cards & panels.                                                                  |
| `borderColor`      | `string`            | Borders and input outlines.                                                      |
| `textColor`        | `string`            | Primary text color.                                                              |
| `companyName`      | `string`            | Used on the verify button (“Verify with …”) and the persistent header.           |
| `logo`             | `string`            | Image URL, or `'default'` to use your org's logo. See below.                     |
| `theme`            | `'light' \| 'dark'` | Initial mode (defaults to `'light'`). With `showThemeToggle`, users can flip it. |

### Logo

The org logo renders as a small circular avatar in the modal header (top-left), persistent on every step, alongside `companyName`.

- `logo: 'https://…/logo.png'` — uses that image directly.
- `logo: 'default'` — pulls your organization's logo configured in the **Toden dashboard** (returned by the server on mount). If your org has no logo set, or the image fails to load, it falls back to a built-in shield icon.
- omitted — no header logo.

```tsx
appearance={{
  primaryColor: "#0F7B6C",
  primaryTextColor: "#FFFFFF",
  surfaceColor: "#F4F7F6",
  borderColor: "#D7E3E0",
  logo: "default",
  theme: "light",
}}
```

## Consent screen copy

The welcome/consent step shows a heading and a short description. Override either through the `consent` prop:

| Field         | Type     | Description                                                                                           |
| ------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| `title`       | `string` | Heading. Defaults to `Welcome, {firstName}` when a first name is known, else `Identity Verification`. |
| `description` | `string` | Sub-text under the heading. Defaults to the built-in regulatory copy.                                 |

Both fields support `{firstName}` and `{lastName}` tokens, replaced with the values from `userData` (empty string when absent), so a custom title can still greet the user by name.

```tsx
consent={{
  title: "Welcome, {firstName}",
  description: "We just need to confirm it's really you. This takes about a minute.",
}}
```

## Success screen copy

After the user submits, the final screen shows a confirmation heading and description. Override either through the `success` prop:

| Field         | Type     | Description                                                                |
| ------------- | -------- | -------------------------------------------------------------------------- |
| `title`       | `string` | Heading. Defaults to `Verification Submitted!`.                            |
| `description` | `string` | Sub-text under the heading. Defaults to the built-in "submitted for review" copy. |

Both fields support the same `{firstName}` / `{lastName}` tokens as `consent`, replaced with the values from `userData` (empty string when absent).

```tsx
success={{
  title: "You're all set, {firstName}!",
  description: "We'll email you once your verification is reviewed.",
}}
```

## Robustness & error handling

The SDK is resilient to flaky networks, denied permissions, and poor capture
conditions, and reports technical failures through `onError` with a typed code.

### Typed errors (`onError`)

`onError` receives a `VerificationError` — a real `Error` (so existing `(error: Error)`
handlers still work) that also carries a typed `code` and optional `details`.
The codes are **identical to the Flutter SDK**:

```ts
import { Verification, VerificationError } from "@toden/react";

<Verification
  {...config}
  onError={(error: VerificationError) => {
    switch (error.code) {
      case "camera_permission_denied": /* ask the user to allow the camera */ break;
      case "insufficient_credits":     /* error.details = { required, balance, currency } */ break;
      case "network_error":
      case "upload_failed":            /* shown only after automatic retries */ break;
    }
  }}
/>
```

| `code`                     | When it fires                                                        |
| -------------------------- | ------------------------------------------------------------------- |
| `network_error`            | Connection failure / timeout, **after retries are exhausted**.      |
| `invalid_api_key`          | Server returned `401`.                                              |
| `insufficient_credits`     | Server returned `402`. `details = { required, balance, currency }`. |
| `upload_failed`            | A media upload failed, **after retries are exhausted**.            |
| `camera_permission_denied` | The user denied (or the OS/browser blocks) camera access.          |
| `feature_disabled`         | Server returned `403` (ID type / feature not enabled for the org). |
| `already_verified`         | The workflow refuses a repeat and this person is already approved on it. The flow ends on "You're already verified". `details.verificationId` names the approval. |
| `verification_pending`     | The workflow refuses a repeat and this person's earlier verification is still being checked. `details.verificationId` names it. |
| `unknown`                  | Anything else.                                                      |

> Voice guidance is TTS **output**, so it needs **no microphone**. The only thing
> that records sound is a workflow with `documentAudio` or `livenessAudio` on, and a refused
> microphone never stops a verification, so there is no microphone error code.

### Voice guidance

The liveness instructions are spoken as well as shown. `voiceGuidance` is a
boolean or `{ enabled?, language?, voice?, localVoice?, localVoiceNeighbours? }`:

- `enabled` (default `true`) turns the spoken prompts on or off.
- `language` (BCP-47, default `'en-US'`) picks the device voice's language and the
  language of Toden's clips (`'en-US'` plays the `en` clips).
- From 4.4.0 a Toden voice speaks by default, chosen for each person: a voice from
  the country of the document being verified (a Nigerian hears a Nigerian voice),
  else a neighbouring country's (Toden's own short list), else `voice`, else an
  American voice. The clips are fetched from the Toden server and played through
  Web Audio, so a Content Security Policy needs only the Toden server in
  `connect-src`, as it already does. A prompt with no clip (a workflow's own
  wording, a language without clips) or a clip that has not loaded is spoken by
  the device's voice, and nothing ever waits on the clips.
- `voice` is a Toden voice id (for example `'lyra'`), usually chosen per workflow
  in the builder: who speaks to anyone the person's country and its neighbours
  have no voice for. `'device'` uses the device's own voice for everyone.
- `localVoice` (`'any'`, the default, `'female'`, `'male'` or `'off'`) is how the
  voice is matched to the person's country. Where the country has no voice of the
  gender asked for, one of its other voices speaks. `'off'` skips the country and
  its neighbours. One voice is chosen per person and kept for the session (the
  same one for the same `userId`).
- `localVoiceNeighbours` (default `true`): `false` skips the neighbouring
  country's voice.

The prop overrides the workflow's setting key by key: `{ voice: 'rory' }` keeps the
workflow's `enabled` and `language`, and a bare `false` turns guidance off whatever
the workflow says. A named Toden voice needs `@toden/react` 4.3.0 or later, and the
automatic choice 4.4.0 or later; earlier versions use the device voice.

```tsx
<Verification apiKey="pk_live_xxx" workflowId="wf_abc123" voiceGuidance={{ voice: 'lyra' }} />
```

### Network resilience

Media uploads and the verify submission are wrapped in exponential-backoff retry
(with jitter), retrying only *transient* failures (network / timeout / `5xx`);
terminal `4xx` surface immediately. The UI shows "Reconnecting… / retrying
(n/3)…" between attempts, and `onError` fires **only after retries are
exhausted** (`upload_failed` for uploads, `network_error` for connectivity).

### Camera permission

If the user denies camera access, the SDK shows a clear "camera access needed"
screen (with how to re-enable it) instead of hanging, and reports
`camera_permission_denied` to `onError`. Document capture additionally offers a
gallery-upload fallback unless `allowDocumentUpload` is `false`. When
`allowDocumentScan` is `false`, document capture never asks for the camera at
all: each side is uploaded as a photo, so only liveness can show this screen.

### Liveness quality guards

- **Multiple faces** — if more than one face is in frame, the challenge pauses
  ("Make sure only your face is visible") and resumes automatically when only
  one face remains. This guards capture quality and a class of spoofing.
- **Lighting** — too-dark *and* too-bright (glare) conditions are detected live
  during liveness and document capture; the SDK shows guidance ("Move to a
  brighter area" / "Too bright. Reduce the glare") and discourages auto-capture
  until lighting is acceptable.

## Documentation

Full documentation, configuration options, and webhook setup: **[docs.toden.co/integrate/sdks/react](https://docs.toden.co/integrate/sdks/react)**.

## Credits

The cartoon person on the screen before the liveness camera is "Toon Head" by [Johan Melin](https://www.johanmelin.com), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It has been changed: it is cut into parts so it can move, it is painted in shades of the workflow's colour, and its long hair is replaced with short hair of our own.
