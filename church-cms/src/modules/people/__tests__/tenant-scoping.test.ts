import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Static guard: people repository must scope by ctx.churchId / memberships.churchId.
 * Full DB cross-tenant tests run once DATABASE_URL is available.
 */
describe('people repository tenant scoping', () => {
  it('filters memberships by churchId from context', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const source = fs.readFileSync(path.join(here, '../repository.ts'), 'utf8');
    assert.match(source, /getPersonInChurchTwigga\(ctx/);
    const twigga = fs.readFileSync(
      path.join(here, '../repository-twigga.ts'),
      'utf8',
    );
    assert.match(twigga, /churchCollection\(ctx\.churchId/);
    assert.match(twigga, /ctx\.churchId/);
    assert.doesNotMatch(source, /body\.churchId|query\.churchId|params\.churchId/);
  });
});
