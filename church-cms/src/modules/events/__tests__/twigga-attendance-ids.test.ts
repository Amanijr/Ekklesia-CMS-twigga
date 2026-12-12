import assert from 'node:assert/strict';
import { it } from 'node:test';
import { resetEnvCache } from '@/platform/config';
import type { Ctx } from '@/platform/auth';
import { getAttendanceSessionByIdTwigga, listAttendanceSessionsForEventTwigga } from '../attendance-twigga';

it('uses document IDs and excludes sessions belonging to another event', async () => {
  const previousFetch = globalThis.fetch;
  const previousToken = process.env.TWIGGA_ACCESS_TOKEN;
  process.env.TWIGGA_ACCESS_TOKEN = 'synthetic-token';
  resetEnvCache();
  const fields = { churchId: 'church-a', eventId: 'event-a', status: 'open', mode: 'headcount', createdAt: '2026-01-01T00:00:00Z' };
  globalThis.fetch = async (url) => String(url).endsWith(':runQuery')
    ? Response.json({ documents: [{ id: 'session-a', fields }, { id: 'session-b', fields: { ...fields, eventId: 'event-b' } }] })
    : Response.json({ fields });
  const ctx: Ctx = { churchId: 'church-a', actor: { userAccountId: 'user-a' }, requestId: 'test', locale: 'en', permissions: new Set() };
  try {
    assert.deepEqual((await listAttendanceSessionsForEventTwigga(ctx, 'event-a')).map((s) => s.id), ['session-a']);
    assert.equal((await getAttendanceSessionByIdTwigga(ctx, 'session-a'))?.id, 'session-a');
  } finally {
    globalThis.fetch = previousFetch;
    if (previousToken === undefined) delete process.env.TWIGGA_ACCESS_TOKEN;
    else process.env.TWIGGA_ACCESS_TOKEN = previousToken;
    resetEnvCache();
  }
});
