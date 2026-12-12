import assert from 'node:assert/strict';
import { it } from 'node:test';
import { resetEnvCache } from '@/platform/config';
import { twiggaGetDocument, twiggaQueryDocuments } from '../document';

it('restores document IDs while preserving explicit and singleton IDs', async () => {
  const previousFetch = globalThis.fetch;
  const previousToken = process.env.TWIGGA_ACCESS_TOKEN;
  process.env.TWIGGA_ACCESS_TOKEN = 'synthetic-token';
  resetEnvCache();
  globalThis.fetch = async (url) => {
    const path = String(url);
    if (path.endsWith(':runQuery')) return Response.json({ documents: [
      { id: 'doc-a', fields: { title: 'A' } },
      { documentId: 'doc-b', fields: { id: 'legacy-id' } },
      { id: 'self', fields: { churchId: 'church-a' } },
    ] });
    return Response.json({ fields: { churchId: 'church-a' } });
  };
  try {
    const rows = await twiggaQueryDocuments('churches/church-a/events', { limit: 10 });
    assert.equal(rows[0]?.fields.id, 'doc-a');
    assert.equal(rows[1]?.fields.id, 'legacy-id');
    assert.equal(rows[2]?.fields.id, undefined);
    assert.equal((await twiggaGetDocument('events', 'doc-a'))?.id, 'doc-a');
    assert.equal((await twiggaGetDocument('church_profile', 'self'))?.id, undefined);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousToken === undefined) delete process.env.TWIGGA_ACCESS_TOKEN;
    else process.env.TWIGGA_ACCESS_TOKEN = previousToken;
    resetEnvCache();
  }
});
