import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlatformCtx } from '@/platform/auth/ctx';
import { listIntegrationTests, runIntegrationTest } from '../integration-test-service';

test('a failed provider connection is saved as diagnostic evidence', async (t) => {
  for (const key of ['TWIGGA_ACCESS_TOKEN', 'RESEND_API_KEY']) {
    const previous = process.env[key];
    process.env[key] = 'fixture-credential';
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }

  const writes: Record<string, unknown>[] = [];
  const request = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url.startsWith('https://api.resend.com/')) {
      assert.ok(init.signal);
      throw new Error('upstream failure containing fixture-credential');
    }
    if (init.method === 'POST') {
      assert.deepEqual(JSON.parse(String(init.body)).filters, [
        { fieldPath: 'provider', op: '==', value: 'email.resend' },
      ]);
      return Response.json({ documents: [{ id: 'run-1', fields: writes[0] }] });
    }
    assert.equal(init.method, 'PUT');
    writes.push(JSON.parse(String(init.body)).fields);
    return new Response(null, { status: 204 });
  });

  const ctx: PlatformCtx = {
    actor: { userAccountId: 'operator-1' },
    requestId: 'correlation-1',
    locale: 'en',
    platformPermissions: new Set(['platform:integrations_read']),
    isPlatformOperator: true,
  };
  await assert.rejects(runIntegrationTest(ctx, 'email.resend'), { status: 403 });
  assert.equal(request.mock.callCount(), 0);

  const writer = { ...ctx, platformPermissions: new Set(['platform:integrations_write']) };
  const result = await runIntegrationTest(writer, 'email.resend');
  assert.equal(result.ok, false);
  assert.equal(result.testType, 'connectivity');
  assert.equal(writes[1]?.action, 'platform.integration.test');
  assert.doesNotMatch(JSON.stringify(writes), /fixture-credential/);
  const history = await listIntegrationTests(ctx, 'email.resend');
  assert.equal(history.items[0]?.correlationId, ctx.requestId);
  assert.equal(history.items[0]?.ok, false);
});
