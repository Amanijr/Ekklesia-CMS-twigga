import assert from 'node:assert/strict';
import { it } from 'node:test';
import { resetEnvCache } from '@/platform/config';
import type { Ctx } from '@/platform/auth';
import { countMembershipsForPersonTwigga, getMembershipForPersonTwigga } from '../repository-twigga';

it('selects only the requested person when Twigga returns unrelated memberships', async () => {
  const originalFetch = globalThis.fetch;
  const originalToken = process.env.TWIGGA_ACCESS_TOKEN;
  process.env.TWIGGA_ACCESS_TOKEN = 'synthetic-test-token';
  resetEnvCache();
  const ctx: Ctx = { churchId: 'church-a', actor: { userAccountId: 'user-a' }, requestId: 'test', locale: 'en', permissions: new Set() };
  globalThis.fetch = async () => Response.json({ documents: [
    { id: 'other', fields: { id: 'other', churchId: 'church-a', personId: 'person-b', status: 'visitor' } },
    { id: 'mine', fields: { id: 'mine', churchId: 'church-a', personId: 'person-a', status: 'active' } },
  ] });
  try {
    assert.equal((await getMembershipForPersonTwigga(ctx, 'person-a'))?.status, 'active');
    assert.equal(await countMembershipsForPersonTwigga(ctx, 'person-a'), 1);
    assert.equal(await getMembershipForPersonTwigga(ctx, 'missing'), null);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalToken === undefined) delete process.env.TWIGGA_ACCESS_TOKEN;
    else process.env.TWIGGA_ACCESS_TOKEN = originalToken;
    resetEnvCache();
  }
});
