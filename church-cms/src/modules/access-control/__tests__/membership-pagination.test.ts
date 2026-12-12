import assert from 'node:assert/strict';
import { it } from 'node:test';
import { resetEnvCache } from '@/platform/config';
import { findActiveOrganisationUserTwigga } from '../repository-twigga';

it('finds a membership beyond the first page while enforcing tenant scope', async () => {
  const originalFetch = globalThis.fetch;
  const originalToken = process.env.TWIGGA_ACCESS_TOKEN;
  process.env.TWIGGA_ACCESS_TOKEN = 'synthetic-test-token';
  resetEnvCache();
  const cursors: unknown[] = [];
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    cursors.push(body.startAfterDocId);
    const documents = body.startAfterDocId
      ? [{ id: 'valid', fields: { id: 'valid', churchId: 'church-a', userAccountId: 'target', personId: 'person-a', status: 'active' } }]
      : Array.from({ length: 10 }, (_, index) => ({
          id: `row-${index}`,
          fields: { churchId: 'church-b', userAccountId: 'target', status: 'active' },
        }));
    return Response.json({ documents });
  };
  try {
    const result = await findActiveOrganisationUserTwigga('church-a', 'target');
    assert.equal(result?.id, 'valid');
    assert.deepEqual(cursors, [undefined, 'row-9']);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalToken === undefined) delete process.env.TWIGGA_ACCESS_TOKEN;
    else process.env.TWIGGA_ACCESS_TOKEN = originalToken;
    resetEnvCache();
  }
});
