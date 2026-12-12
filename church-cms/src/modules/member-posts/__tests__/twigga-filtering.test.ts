import assert from 'node:assert/strict';
import { it } from 'node:test';
import { resetEnvCache } from '@/platform/config';
import type { Ctx } from '@/platform/auth';
import { listMemberPostsByPersonTwigga, listPublishedMemberPostsTwigga, countMemberPostsSinceTwigga } from '../repository-twigga';

it('enforces author and publication filters when Twigga returns unrelated rows', async () => {
  const originalFetch = globalThis.fetch;
  const originalToken = process.env.TWIGGA_ACCESS_TOKEN;
  process.env.TWIGGA_ACCESS_TOKEN = 'synthetic-test-token';
  resetEnvCache();
  const ctx: Ctx = { churchId: 'church-a', actor: { userAccountId: 'user-a' }, requestId: 'test', locale: 'en', permissions: new Set() };
  globalThis.fetch = async () => Response.json({ documents: [
    { id: 'one', fields: { id: 'one', churchId: 'church-a', personId: 'person-a', status: 'pending', createdAt: '2026-01-01T00:00:00Z' } },
    { id: 'two', fields: { id: 'two', churchId: 'church-a', personId: 'person-b', status: 'published', createdAt: '2026-01-01T00:00:00Z' } },
  ] });
  try {
    assert.deepEqual((await listMemberPostsByPersonTwigga(ctx, 'person-a', { limit: 10 })).map((p) => p.id), ['one']);
    assert.deepEqual((await listPublishedMemberPostsTwigga(ctx, 10)).map((p) => p.id), ['two']);
    assert.equal(await countMemberPostsSinceTwigga(ctx, 'person-a', new Date('2025-01-01')), 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalToken === undefined) delete process.env.TWIGGA_ACCESS_TOKEN;
    else process.env.TWIGGA_ACCESS_TOKEN = originalToken;
    resetEnvCache();
  }
});
