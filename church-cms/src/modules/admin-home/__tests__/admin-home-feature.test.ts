import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

describe('admin home summary', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const srcRoot = path.join(here, '../../..');

  it('exposes a single dashboard GET', () => {
    assert.ok(
      fs.existsSync(path.join(srcRoot, 'app/api/v1/admin/home/route.ts')),
    );
    const client = fs.readFileSync(
      path.join(srcRoot, 'app/(admin)/admin/dashboard/dashboard-client.tsx'),
      'utf8',
    );
    assert.match(client, /\/api\/v1\/admin\/home/);
    assert.doesNotMatch(client, /\/api\/v1\/people\?limit=1/);
  });
});
