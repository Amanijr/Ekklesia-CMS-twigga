import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlatformCtx } from '@/platform/auth/ctx';
import { inspectSupportContent, inspectSupportContentQuerySchema } from '../support-content';

test('content inspection requires the operator’s active case and returns metadata only', async (t) => {
  const token = process.env.TWIGGA_ACCESS_TOKEN;
  process.env.TWIGGA_ACCESS_TOKEN = 'fixture-token';
  t.after(() => {
    if (token === undefined) delete process.env.TWIGGA_ACCESS_TOKEN;
    else process.env.TWIGGA_ACCESS_TOKEN = token;
  });
  const sessionId = '00000000-0000-4000-8000-000000000001';
  const churchId = '00000000-0000-4000-8000-000000000002';
  const contentId = '00000000-0000-4000-8000-000000000003';
  const caseId = '00000000-0000-4000-8000-000000000004';
  const operator = 'operator-1';
  const storedSession = {
    churchId,
    caseId,
    operatorUserId: operator,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    status: 'active',
  };
  const supportCase = { churchId, status: 'open' };
  const content = {
    churchId,
    status: 'published',
    publishedAt: '2026-12-01T09:00:00Z',
    body: 'fixture private body',
    personId: 'fixture person',
  };
  const events: Array<Record<string, unknown>> = [];
  const reads: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname.split('/collections')[1]!;
    if (init.method === 'PUT') {
      assert.match(path, /^\/platform\/audit_events\/docs\//);
      events.push(JSON.parse(String(init.body)).fields);
      return new Response(null, { status: 204 });
    }
    reads.push(path);
    switch (path) {
      case `/platform/support_sessions/docs/${sessionId}`:
        return Response.json({ fields: storedSession });
      case `/platform/support_cases/docs/${caseId}`:
        return Response.json({ fields: supportCase });
      case `/churches/${churchId}/member_posts/docs/${contentId}`:
        return Response.json({ fields: content });
      default:
        return new Response(null, { status: 404 });
    }
  });
  const ctx: PlatformCtx = {
    locale: 'en',
    actor: { userAccountId: operator },
    requestId: 'fixture-request',
    isPlatformOperator: true,
    platformPermissions: new Set(['platform:support_cases']),
  };
  const query = inspectSupportContentQuerySchema.parse({
    sessionId, contentId, kind: 'member_post',
  });
  await assert.rejects(inspectSupportContent({ ...ctx, platformPermissions: new Set() }, query), { status: 403 });
  assert.equal(reads.length, 0);
  await assert.rejects(inspectSupportContent({ ...ctx, actor: { userAccountId: 'another-operator' } }, query), { status: 404 });
  assert.equal(reads.length, 1);

  supportCase.status = 'resolved';
  await assert.rejects(inspectSupportContent(ctx, query), { status: 404 });
  assert.ok(!reads.some((path) => path.startsWith('/churches/')));
  supportCase.status = 'open';

  const result = await inspectSupportContent(ctx, query);
  assert.deepEqual(result, {
    id: contentId,
    kind: 'member_post',
    status: 'published',
    createdAt: null,
    updatedAt: null,
    publishedAt: '2026-12-01T09:00:00.000Z',
  });
  assert.equal(events[0]?.action, 'platform.support.content.inspect');
  assert.doesNotMatch(JSON.stringify(events), /fixture private body|fixture person/);
});
