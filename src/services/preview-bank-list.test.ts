import { describe, expect, it } from 'vitest';

import type { VerificationApi } from './api';
import { withPreviewMocks } from './preview-mock';

// The builder preview reads the server's real bank list (every bank), and
// only falls back to the few banks it carries when the server cannot answer.

const served = { country: 'NG', banks: Array.from({ length: 292 }, (_, i) => ({ code: String(i), name: `Bank ${i}` })), fields: [] };

/** A preview client over a stand-in API whose bank list answers or fails. */
const preview = (answer: () => Promise<unknown>) => withPreviewMocks({ bankAccountBanks: answer } as unknown as VerificationApi);

describe('the preview bank list', () => {
  it('shows every bank the server serves', async () => {
    const list = await preview(async () => served).bankAccountBanks('NG', 'person');
    expect(list.banks).toHaveLength(292);
    expect(list.fields?.length).toBeGreaterThan(0);
  });

  it('falls back to the real banks it carries when the server cannot answer', async () => {
    const list = await preview(async () => { throw new Error('feature_disabled'); }).bankAccountBanks('KE', 'person');
    expect(list.banks.map((b) => b.name)).toContain('KCB');
  });
});
