import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPinTwigga } from '@/platform/auth/pin-hash';
import type { PlatformCtx } from '@/platform/auth/ctx';
import { reissueAdminInvite, runTenantProvisioning } from '../registration-service';

function useFixtureEnvironment(t: import('node:test').TestContext) {
  const env = {
    TWIGGA_ACCESS_TOKEN: 'test-token',
    RESEND_API_KEY: undefined,
    SENDLY_API_KEY: undefined,
    AUTH_SMTP_HOST: undefined,
  };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  t.mock.method(console, 'info', () => {});
  t.mock.method(console, 'error', () => {});
}

test('a completed provision survives timeline and invite delivery failures', async (t) => {
  useFixtureEnvironment(t);

  const provisionPath = '/platform/provisioning/docs/request-1';
  const applicationPath = '/platform/registration_applications/docs/app-1';
  const documents = new Map<string, Record<string, unknown>>([
    [provisionPath, { id: 'request-1', applicationId: 'app-1', status: 'queued' }],
    [applicationPath, {
      id: 'app-1',
      officialName: 'Example Church',
      representativeName: 'Example Administrator',
      email: 'admin@example.test',
    }],
  ]);
  const statuses: unknown[] = [];
  const events: unknown[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname.split('/collections')[1]!;
    if (init.method === 'POST') return Response.json({ documents: [] });
    if (init.method === 'GET') {
      const fields = documents.get(path);
      return fields ? Response.json({ fields }) : new Response(null, { status: 404 });
    }

    assert.equal(init.method, 'PUT');
    const { fields } = JSON.parse(String(init.body));
    if (path === provisionPath) statuses.push(fields.status);
    if (path.startsWith('/platform/registration_events/docs/')) {
      events.push(fields.eventType);
      if (fields.eventType === 'provisioned') return new Response(null, { status: 400 });
    }
    documents.set(path, fields);
    return new Response(null, { status: 204 });
  });

  const result = await runTenantProvisioning('request-1');
  assert.ok(result.churchId);
  assert.deepEqual(result, { ok: true, status: 'succeeded', churchId: result.churchId });
  assert.deepEqual(await runTenantProvisioning('request-1'), result);
  assert.deepEqual(statuses, ['running', 'succeeded']);
  assert.deepEqual(events, ['provisioned', 'admin_invite_delivery_failed']);
  assert.equal(documents.get(applicationPath)?.resultingChurchId, result.churchId);
});


test('an authorized operator can replace a pending activation link without creating a tenant', async (t) => {
  useFixtureEnvironment(t);
  const provisionPath = '/platform/provisioning/docs/request-1';
  const profilePath = '/churches/church-1/church_profile/docs/self';
  const provision = {
    id: 'request-1',
    applicationId: 'app-1',
    status: 'succeeded',
    churchId: 'church-1',
    adminUserAccountId: 'admin-1',
    adminInviteTokenHash: 'old-hash',
  };
  const profile = { lifecycleStatus: 'pending_activation' };
  const documents = new Map<string, Record<string, unknown>>([
    [provisionPath, provision],
    [profilePath, profile],
    ['/platform/registration_applications/docs/app-1', {
      id: 'app-1',
      officialName: 'Example Church',
      status: 'approved',
      email: 'admin@example.test',
      emailVerifiedAt: '2026-12-01T10:00:00.000Z',
    }],
    ['/identity/credentials/docs/operator-1', {
      passwordHash: await hashPinTwigga('123456'),
    }],
  ]);
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname.split('/collections')[1]!;
    if (init.method === 'POST') {
      return Response.json({
        documents: path.startsWith('/identity/user_accounts')
          ? [{ id: 'admin-1', fields: {} }]
          : [],
      });
    }
    if (init.method === 'GET') {
      const fields = documents.get(path);
      return fields ? Response.json({ fields }) : new Response(null, { status: 404 });
    }
    assert.equal(init.method, 'PUT');
    assert.match(path, /^\/platform\/(audit_events|registration_events|provisioning)\//);
    documents.set(path, JSON.parse(String(init.body)).fields);
    return new Response(null, { status: 204 });
  });
  const ctx: PlatformCtx = {
    actor: { userAccountId: 'operator-1' },
    requestId: 'test-request',
    locale: 'en',
    platformPermissions: new Set(['platform:applications_decide']),
    isPlatformOperator: true,
  };
  const body = { pin: '123456', reason: 'Original invitation expired' };
  await assert.rejects(
    reissueAdminInvite({ ...ctx, platformPermissions: new Set(['platform:applications_review']) }, 'request-1', body),
    { status: 403 },
  );
  assert.equal(fetchMock.mock.callCount(), 0);
  await assert.rejects(reissueAdminInvite(ctx, 'request-1', { ...body, pin: '654321' }), { status: 403 });
  assert.equal(documents.get(provisionPath)?.adminInviteTokenHash, 'old-hash');

  profile.lifecycleStatus = 'active';
  await assert.rejects(reissueAdminInvite(ctx, 'request-1', body), { status: 409 });

  profile.lifecycleStatus = 'pending_activation';
  const result = await reissueAdminInvite(ctx, 'request-1', body);
  assert.deepEqual(Object.keys(result).sort(), ['accepted', 'expiresAt']);
  assert.equal(result.accepted, false);
  assert.notEqual(documents.get(provisionPath)?.adminInviteTokenHash, 'old-hash');
  assert.equal(documents.get(provisionPath)?.adminInviteExpiresAt, result.expiresAt);
  assert.equal(documents.get(provisionPath)?.status, 'succeeded');
  assert.ok([...documents.values()].some((doc) => doc.eventType === 'admin_invite_reissued_delivery_failed'));
  await assert.rejects(reissueAdminInvite(ctx, 'request-1', body), { status: 429 });
});
