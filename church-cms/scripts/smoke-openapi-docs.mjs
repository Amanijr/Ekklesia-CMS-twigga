#!/usr/bin/env node
/**
 * Smoke: OpenAPI artifact + optional live docs routes.
 * Usage:
 *   node scripts/smoke-openapi-docs.mjs
 *   BASE_URL=http://127.0.0.1:3000 node scripts/smoke-openapi-docs.mjs
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const baseUrl = process.env.BASE_URL || process.env.PILOT_BASE_URL || '';

function main() {
  const openapi = JSON.parse(
    readFileSync(join(root, 'docs/api/openapi.json'), 'utf8'),
  );
  const ops = Object.values(openapi.paths || {}).reduce(
    (n, item) => n + Object.keys(item).filter((k) => !k.startsWith('x-')).length,
    0,
  );
  if (ops < 167) {
    throw new Error(`expected >=167 operations, got ${ops}`);
  }
  if (!openapi.paths['/api/v1/health']?.get) {
    throw new Error('missing GET /api/v1/health');
  }
  if (!openapi.paths['/api/v1/auth/login']?.post?.requestBody) {
    throw new Error('login overlay missing requestBody');
  }
  console.log('SMOKE_OPENAPI_ARTIFACT_OK', { operations: ops });

  if (!baseUrl) return;

  return (async () => {
    const origin = new URL(baseUrl);
    if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password) {
      throw new Error('BASE_URL must be an HTTP(S) URL without credentials');
    }
    const timeoutMs = Number(process.env.SMOKE_TIMEOUT_MS ?? 10_000);
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 120_000) {
      throw new Error('SMOKE_TIMEOUT_MS must be an integer between 1000 and 120000');
    }
    const get = (path, headers) => fetch(new URL(path, origin), {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const requestId = 'smoke_release_liveness';
    const health = await get('/api/v1/health', { 'X-Request-Id': requestId });
    if (!health.ok || health.headers.get('x-request-id') !== requestId) {
      throw new Error(`liveness or request ID failed (HTTP ${health.status})`);
    }
    const payload = await health.json();
    if (payload.data?.status !== 'ok' || payload.data?.service !== 'church-cms') {
      throw new Error('unexpected church CMS liveness payload');
    }
    for (const path of [
      '/api/v1/platform/me',
      '/api/v1/platform/accounts/directory',
      '/api/v1/platform/support/content',
    ]) {
      const response = await get(path);
      if (response.status !== 401 && response.status !== 403) {
        throw new Error(`expected anonymous denial from ${path}, got HTTP ${response.status}`);
      }
    }
    console.log('SMOKE_PLATFORM_ANONYMOUS_OK', { health: health.status });

    const spec = await get('/api/openapi.json');
    if (!spec.ok) {
      throw new Error(`openapi.json HTTP ${spec.status}`);
    }
    const docs = await get('/api/docs');
    if (!docs.ok) {
      throw new Error(`docs HTTP ${docs.status}`);
    }
    const html = await docs.text();
    if (!html.includes('swagger-ui')) {
      throw new Error('docs HTML missing swagger-ui');
    }
    console.log('SMOKE_OPENAPI_HTTP_OK', {
      openapi: spec.status,
      docs: docs.status,
    });
  })();
}

Promise.resolve(main()).catch((error) => {
  console.error('SMOKE_OPENAPI_FAIL', error);
  process.exitCode = 1;
});
