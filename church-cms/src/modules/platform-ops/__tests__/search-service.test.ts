import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlatformCtx } from '@/platform/auth/ctx';
import { searchPlatform } from '../search-service';

function context(...permissions: string[]): PlatformCtx {
  return {
    actor: { userAccountId: 'operator-1' },
    requestId: 'request-1',
    locale: 'en',
    platformPermissions: new Set(permissions),
    isPlatformOperator: true,
  };
}

test('search reads application records only for authorized reviewers', async (t) => {
  const previousToken = process.env.TWIGGA_ACCESS_TOKEN;
  process.env.TWIGGA_ACCESS_TOKEN = 'test-token';
  t.after(() => {
    if (previousToken === undefined) delete process.env.TWIGGA_ACCESS_TOKEN;
    else process.env.TWIGGA_ACCESS_TOKEN = previousToken;
  });

  const fetchMock = t.mock.method(globalThis, 'fetch', async (input: string) => {
    assert.match(input, /\/platform\/registration_applications:runQuery$/);
    return Response.json({
      documents: [{
        id: 'application-1',
        fields: {
          officialName: 'Example Church',
          country: 'TZ',
          status: 'under_review',
          email: 'applicant@example.test',
          applicantAccessTokenHash: 'fixture',
        },
      }],
    });
  });

  const query = { q: 'example' };
  assert.deepEqual(await searchPlatform(context('platform:read'), query), {
    query: 'example',
    results: [],
  });
  assert.equal(fetchMock.mock.callCount(), 0);

  const result = await searchPlatform(context('platform:applications_review'), query);
  assert.deepEqual(result.results, [{
    id: 'application-1',
    kind: 'application',
    primary: 'Example Church',
    secondary: 'TZ',
    status: 'under_review',
    href: '/platform/churches/applications/application-1',
  }]);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test('audit search uses direct request and entity lookups beyond the recent window', async (t) => {
  const previousToken = process.env.TWIGGA_ACCESS_TOKEN;
  process.env.TWIGGA_ACCESS_TOKEN = 'test-token';
  t.after(() => {
    if (previousToken === undefined) delete process.env.TWIGGA_ACCESS_TOKEN;
    else process.env.TWIGGA_ACCESS_TOKEN = previousToken;
  });
  const fields: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.match(url, /\/platform\/audit_events:runQuery$/);
    const { filters } = JSON.parse(String(init.body));
    if (filters.length === 0) return Response.json({ documents: [] });
    assert.equal(filters[0].value, 'request-older');
    fields.push(filters[0].fieldPath);
    return Response.json({
      documents: [{
        id: 'audit-older',
        fields: {
          requestId: 'request-older',
          entityId: 'request-older',
          entityType: 'church',
          action: 'platform.church.lifecycle',
        },
      }],
    });
  });

  const result = await searchPlatform(
    context('platform:read', 'platform:audit_read'),
    { q: 'request-older' },
  );
  assert.deepEqual(fields.sort(), ['entityId', 'requestId']);
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0]?.href, '/platform/audit/audit-older');
});
