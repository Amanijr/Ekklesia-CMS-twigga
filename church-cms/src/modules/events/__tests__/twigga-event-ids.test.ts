import assert from 'node:assert/strict';
import { it } from 'node:test';
import { resetEnvCache } from '@/platform/config';
import type { Ctx } from '@/platform/auth';
import { getEventTwigga, listEventsTwigga } from '../events-twigga';

it('uses Twigga document IDs for event list and detail', async () => {
  const previousFetch = globalThis.fetch;
  const previousToken = process.env.TWIGGA_ACCESS_TOKEN;
  process.env.TWIGGA_ACCESS_TOKEN = 'synthetic-token';
  resetEnvCache();
  const fields = { churchId: 'church-a', title: 'Demo event', status: 'scheduled', serviceDate: '2027-02-20' };
  globalThis.fetch = async (url) => String(url).endsWith(':runQuery')
    ? Response.json({ documents: [{ id: 'event-a', fields }] })
    : Response.json({ fields });
  const ctx: Ctx = { churchId: 'church-a', actor: { userAccountId: 'user-a' }, requestId: 'test', locale: 'en', permissions: new Set() };
  try {
    assert.equal((await listEventsTwigga(ctx, { limit: 50 }))[0]?.id, 'event-a');
    assert.equal((await getEventTwigga(ctx, 'event-a'))?.id, 'event-a');
  } finally {
    globalThis.fetch = previousFetch;
    if (previousToken === undefined) delete process.env.TWIGGA_ACCESS_TOKEN;
    else process.env.TWIGGA_ACCESS_TOKEN = previousToken;
    resetEnvCache();
  }
});
