import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

describe('withTenantTx', () => {
  it('runs tenant work against the document client', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const source = readFileSync(join(here, '../with-tenant.ts'), 'utf8');
    assert.match(source, /getDb/);
    assert.match(source, /churchId/);
  });

  it('does not open a Postgres transaction client', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const source = readFileSync(
      join(here, '../transactional-client.ts'),
      'utf8',
    );
    assert.equal(source.includes('neon-serverless'), false);
    assert.equal(source.includes('NeonPool'), false);
    assert.match(source, /getDb/);
  });
});
