import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { defaultText } from '../i18n';
import { biometricConsentCopy } from '../lib/biometric-consent';
import { BiometricConsentScreen } from './BiometricConsentScreen';

// House idiom for source-scan tests: the path comes off the URL itself.
const read = (p: string) => readFileSync(new URL(p, import.meta.url).pathname, 'utf8');
const noop = () => undefined;
const copy = biometricConsentCopy(defaultText, 24);
const render = (props: Partial<Parameters<typeof BiometricConsentScreen>[0]> = {}) =>
  renderToStaticMarkup(
    <BiometricConsentScreen copy={copy} policyUrl={null} sending={false} errorMessage={null} onAgree={noop} {...props} />,
  );

describe('the biometric consent screen', () => {
  it('shows the text above ONE button, with no checkbox and no decline', () => {
    const html = render();
    expect(html).toContain('Consent to use your face data');
    expect(html).toContain('no longer than 24 months');
    expect(html).toContain('processed by Toden on its behalf');
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain('Agree and continue');
    expect(html).not.toContain('type="checkbox"');
    expect(html).not.toContain('Read the biometric data policy');
  });

  it('links the policy, opening outside the flow, only when the server gives one', () => {
    const html = render({ policyUrl: 'https://example.com/biometric-policy' });
    expect(html).toContain('href="https://example.com/biometric-policy"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('Read the biometric data policy');
  });

  it('keeps the button under a retryable error, and holds it while sending', () => {
    const failed = render({ errorMessage: defaultText('general.error.unknown') });
    expect(failed).toContain('role="alert"');
    expect(failed).toContain('Something went wrong. Please try again.');
    expect(failed).toContain('Agree and continue');
    expect(render({ sending: true })).toMatch(/<button[^>]*disabled/);
  });

  it('stands in front of the face capture, and remembers only a recorded agreement', () => {
    const modal = read('../components/VerificationModal.tsx');
    expect(modal).toMatch(/<BiometricConsentGate>\s*<LivenessStep \/>\s*<\/BiometricConsentGate>/);
    const gate = read('./BiometricConsentGate.tsx');
    expect(gate).toMatch(/if \(outcome === 'given'\) \{\s*rememberAgreedInFlow/);
    expect(gate).toContain("hasAgreedInFlow(flow, sessionId) ? 'clear' : 'checking'");
  });
});
