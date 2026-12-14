import { expect, it } from 'vitest';
import { WHATSAPP_WATCH_DELAYS_MS } from './challenge-poller';
import { describeInMonorepo } from '../__tests__/monorepo';
import { runRow, VECTORS } from '../__tests__/contact-engine-vectors';
import { DEFAULT_TEXTS } from '../i18n/catalogue';
import { defaultText } from '../i18n/translate';
import { describeSendError } from './contact-errors';
import { engineView } from './contact-engine-view';
import { pollBudgetKey } from './contact-engine-state';
import { MAX_SEND_IN_PROGRESS_BUDGETS } from './contact-engine-resend';
import { RETRY_BEHIND_CHECK_MAX_MS } from './resend-retry';

// Every row of the shared table through this SDK's reducer and view. The
// React Native and Flutter SDKs run the same rows; a change to the table
// changes all three.

const STEP_FIELDS = new Set(['clearCode', 'poll', 'effect', 'requestId']);

describeInMonorepo('phone code engine vectors: rows', () => {
  it('has the table', () => {
    expect(VECTORS.rows.length).toBe(161);
  });

  it('asks about a WhatsApp code Core may still text instead with the table\'s backoff', () => {
    expect(WHATSAPP_WATCH_DELAYS_MS).toEqual(VECTORS.constants.whatsappWatchDelaysMs);
    expect(WHATSAPP_WATCH_DELAYS_MS.reduce((a, b) => a + b, 0)).toBe(60_000);
  });

  it('waits behind a check for as long as the table says', () => {
    expect(RETRY_BEHIND_CHECK_MAX_MS).toBe(VECTORS.constants.retryBehindCheckMaxMs);
  });

  it('caps the fresh poll budgets a code gets from 409 send_in_progress as the table says', () => {
    expect(MAX_SEND_IN_PROGRESS_BUDGETS).toBe(VECTORS.constants.maxSendInProgressBudgets);
  });

  it.each(VECTORS.rows.map((row) => [row.name, row] as const))('%s', (_name, row) => {
    const { step, answer, nowMs } = runRow(row);
    const view = engineView(step.state, { nowMs });
    const actual: Record<string, unknown> = {
      ...view,
      ...Object.fromEntries([...STEP_FIELDS].map((k) => [k, step[k as keyof typeof step]])),
      pollBudget: pollBudgetKey(step.state),
    };
    const picked = Object.fromEntries(Object.keys(row.expect).map((k) => [k, actual[k]]));
    expect(picked).toEqual(row.expect);
    // A legacy-owned alert is today's describer, word for word.
    if (step.state.error?.source === 'legacy' && row.call === 'send') {
      expect(describeSendError(answer.error, defaultText)).toBe(row.expect.errorText);
    }
  });
});

describeInMonorepo('phone code engine vectors: texts', () => {
  it('has 39 texts', () => {
    expect(Object.keys(VECTORS.texts)).toHaveLength(39);
  });

  it.each(Object.entries(VECTORS.texts))('%s is the catalogue default', (key, text) => {
    expect(DEFAULT_TEXTS[key]).toBe(text);
  });
});
