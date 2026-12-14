import type { TextGroup } from '../types';

/**
 * The biometric consent screen (steps/BiometricConsentScreen.tsx), shown before
 * the first face capture when the server says the session must ask. Not
 * customisable: the person agrees to exactly these words, versioned by
 * BIOMETRIC_CONSENT_TEXT_VERSION (lib/biometric-consent.ts), so any change to
 * the English needs a new version.
 *
 * Mirrored by the React Native SDK (src/i18n/fixed/biometricConsent.ts) and the
 * Flutter SDK (lib/src/i18n/defaults_biometric_consent.dart): the same keys,
 * the same wording.
 */
export const BIOMETRIC_CONSENT_TEXTS: TextGroup = {
  id: 'biometricConsent',
  title: 'Biometric consent',
  entries: [
    { key: 'biometricConsent.title', label: 'Title', default: 'Consent to use your face data' },
    {
      key: 'biometricConsent.body.collect',
      label: 'What is collected',
      default:
        'To verify your identity, we collect face geometry from your selfie and from the photo on your ID. This is biometric data.',
      multiline: true,
    },
    {
      key: 'biometricConsent.body.purpose',
      label: 'What it is used for',
      default: 'It is used only to confirm that you are the person on the ID and to detect fraud.',
      multiline: true,
    },
    {
      key: 'biometricConsent.body.sharing',
      label: 'Who it is shared with',
      default: 'It is shared with the organisation that asked you to verify, and processed by Toden on its behalf.',
      multiline: true,
    },
    {
      key: 'biometricConsent.body.retention',
      label: 'How long it is kept',
      default: 'It is kept for no longer than {months} months, and deleted sooner once it is no longer needed.',
      placeholders: ['months'],
      multiline: true,
    },
    { key: 'biometricConsent.policyLink', label: 'Policy link', default: 'Read the biometric data policy' },
    { key: 'biometricConsent.agreeButton', label: 'Agree button', default: 'Agree and continue' },
  ],
};
