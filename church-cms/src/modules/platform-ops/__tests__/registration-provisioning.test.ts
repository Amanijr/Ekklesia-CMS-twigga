import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runTenantProvisioning } from '../registration-service';

test('a completed provision survives timeline and invite delivery failures', async (t) => {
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
