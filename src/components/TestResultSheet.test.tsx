// node:fs / node:path are declared in node-builtins.d.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { testResultChoices, type TestOutcome } from '../lib/test-result';

const ctx: {
  served: { environment?: string; testResultPicker?: boolean };
  pick: TestOutcome | null;
  chosen: boolean;
  step: string;
  verificationId: string | null;
} = { served: {}, pick: null, chosen: false, step: 'id-type', verificationId: null };

vi.mock('../i18n', () => ({ useText: () => (key: string, vars?: Record<string, string>) => (vars ? `${key}:${JSON.stringify(vars)}` : key) }));
vi.mock('../context/VerificationConfigContext', () => ({
  useVerificationConfig: () => ({ serverConfig: { status: 'ready', idTypes: [], ...ctx.served } }),
}));
vi.mock('../context/VerificationContext', () => ({
  useVerificationContext: () => ({
    state: { testOutcome: ctx.pick, testOutcomeChosen: ctx.chosen, currentStep: ctx.step, verificationId: ctx.verificationId },
    dispatch: () => undefined,
  }),
}));

import { TestResultSheetBody } from './TestResultSheet';
import { SandboxBanner } from './SandboxBanner';

const SRC = join(new URL('..', import.meta.url).pathname);

// The sheet's title and description are Radix dialog parts, which need the
// dialog around them; a static render has no portal, so the body is drawn in
// a bare Root.
const sheet = (environment: string, pick: TestOutcome | null) =>
  renderToStaticMarkup(
    <DialogPrimitive.Root>
      <TestResultSheetBody
        choices={testResultChoices(environment)}
        pick={pick}
        onPick={() => undefined}
        onClose={() => undefined}
        onContinue={() => undefined}
      />
    </DialogPrimitive.Root>,
  );

describe('the Test result sheet', () => {
  it('opens on the title, the For testers tag and the description', () => {
    const html = sheet('DEVELOPMENT', null);
    expect(html).toContain('testResult.title');
    expect(html).toContain('testResult.tag');
    expect(html).toContain('testResult.body');
    expect(html).toContain('common.close');
  });

  it('lists the results as one radio group with Continue at its foot', () => {
    const html = sheet('DEVELOPMENT', null);
    expect(html).toContain('role="radiogroup"');
    expect(html.match(/role="radio"/g)?.length).toBe(4);
    expect(html.match(/data-sheet-row/g)?.length).toBe(4);
    expect(html).toContain('data-sheet-card');
    expect(html.indexOf('common.continue')).toBeGreaterThan(html.lastIndexOf('testResult.option.declined'));
  });

  it('in Development, offers Real result first and checks it', () => {
    expect(testResultChoices('DEVELOPMENT')).toEqual([null, 'approved', 'review', 'declined']);
    const html = sheet('DEVELOPMENT', testResultChoices('DEVELOPMENT')[0]!);
    expect(html).toMatch(/aria-checked="true"[^>]*>(?:(?!<\/button>).)*testResult\.option\.real/);
    expect(html.match(/aria-checked="true"/g)?.length).toBe(1);
  });

  it('in Sandbox, offers only the three results and checks Approved', () => {
    expect(testResultChoices('SANDBOX')).toEqual(['approved', 'review', 'declined']);
    const html = sheet('SANDBOX', testResultChoices('SANDBOX')[0]!);
    expect(html).not.toContain('testResult.option.real');
    expect(html.match(/role="radio"/g)?.length).toBe(3);
    expect(html).toMatch(/aria-checked="true"[^>]*>(?:(?!<\/button>).)*testResult\.option\.approved/);
  });

  it('keeps one radio in the tab order: the checked one', () => {
    const html = sheet('DEVELOPMENT', 'review');
    expect(html.match(/tabindex="0"/g)?.length).toBe(1);
    expect(html).toMatch(/aria-checked="true"[^>]*tabindex="0"/);
  });
});

describe('the opening step', () => {
  it('no longer draws the inline card', () => {
    const modal = readFileSync(join(SRC, 'components/VerificationModal.tsx'), 'utf8');
    expect(modal).not.toContain('TestResultCard');
    expect(modal).toContain('<TestResultGate active={shownStep === state.openingStep}>');
  });
});

const banner = () => renderToStaticMarkup(<SandboxBanner />);
const reset = (over: Partial<typeof ctx>) => Object.assign(ctx, { pick: null, chosen: false, step: 'id-type', verificationId: null }, over);

describe('the environment banner', () => {
  it('names the pick only while one is set, as plain text with no button', () => {
    ctx.served = { environment: 'SANDBOX', testResultPicker: true };
    reset({});
    expect(banner()).not.toContain('test-result-indicator');
    reset({ pick: 'review', chosen: true });
    const html = banner();
    expect(html).toContain('testResult.indicator');
    expect(html).toContain('testResult.option.review');
    expect(html).toMatch(/<span[^>]*data-testid="test-result-indicator"/);
    expect(html).not.toContain('<button');
    // One line, as React Native and Flutter: the pick takes the note's place.
    expect(html).not.toContain('general.sandboxBanner.sandboxNote');
    expect(html).not.toContain('flex-wrap');
    ctx.served = { environment: 'SANDBOX' };
    expect(banner()).not.toContain('test-result-indicator');
  });
});

describe("the header's tester control", () => {
  it('sits in the header capsule', () => {
    expect(readFileSync(join(SRC, 'components/VerificationHeader.tsx'), 'utf8')).toMatch(/<HeaderControls>[\s\S]*<TestResultControl \/>[\s\S]*<\/HeaderControls>/);
  });
});
