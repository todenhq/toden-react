import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { VerificationProvider } from '../context/VerificationContext';
import { VerificationConfigProvider } from '../context/VerificationConfigContext';
import { createVerificationApi } from '../services/api';
import { ContactVerificationStep } from './ContactVerificationStep';

// The step and its two hooks (useContactChallenge, useContactEngine) render
// inside the real providers: no engine state before the first send, so the
// first paint is today's legacy screen with no delivery line.

const api = createVerificationApi('https://core.example.test', 'pk_test_example');

function render(channel: 'email' | 'phone') {
  return renderToStaticMarkup(
    <VerificationProvider>
      <VerificationConfigProvider apiKey="pk_test_example" country="NG" apiOverride={api} serverConfigOverride={{ status: 'ready', idTypes: [] }}>
        <ContactVerificationStep channel={channel} />
      </VerificationConfigProvider>
    </VerificationProvider>,
  );
}

describe('the contact step renders', () => {
  it.each(['phone', 'email'] as const)('the %s step paints its first screen without the engine', (channel) => {
    const html = render(channel);
    expect(html).toContain('<form');
    expect(html).not.toContain('aria-live="polite"');
  });
});
