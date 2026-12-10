import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { sendResendEmail } from '../resend-email.ts';
import { resetEnvCache } from '../../config/env.ts';

describe('resend email', () => {
  it('reports missing configuration without a key', async () => {
    const previous = process.env.RESEND_API_KEY;
    delete process.env.RESEND_API_KEY;
    resetEnvCache();
    try {
      const result = await sendResendEmail({
        to: 'delivered@resend.dev',
        subject: 'Test',
        text: 'Hello',
      });
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.error, 'resend_not_configured');
    } finally {
      if (previous) process.env.RESEND_API_KEY = previous;
      resetEnvCache();
    }
  });
});
