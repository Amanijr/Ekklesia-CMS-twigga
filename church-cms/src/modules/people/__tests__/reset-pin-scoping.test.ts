import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Static guards for admin PIN reset — tenant scope + no PIN in audit metadata.
 */
describe('reset PIN tenant scoping', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));

  it('repository lookup scopes by ctx.churchId and personId', () => {
    const source = fs.readFileSync(path.join(here, '../repository.ts'), 'utf8');
    assert.match(source, /findLoginAccountForPersonInChurch/);
    const twigga = fs.readFileSync(
      path.join(here, '../repository-twigga.ts'),
      'utf8',
    );
    assert.match(twigga, /organisation_users/);
    assert.match(twigga, /ctx\.churchId/);
    assert.match(twigga, /personId/);
  });

  it('service requires people:update and sanitizes audit metadata', () => {
    const source = fs.readFileSync(path.join(here, '../service.ts'), 'utf8');
    assert.match(source, /assertCanUpdatePeople\(ctx, personId\)/);
    assert.match(source, /sanitizeAuditMetadata/);
    assert.match(source, /people\.pin\.reset/);
    assert.doesNotMatch(
      source,
      /metadata:\s*\{[^}]*\bpin\b/i,
    );
  });

  it('exposes POST /api/v1/people/[id]/reset-pin', () => {
    const route = path.join(
      here,
      '../../../app/api/v1/people/[id]/reset-pin/route.ts',
    );
    const source = fs.readFileSync(route, 'utf8');
    assert.match(source, /resetPersonPin/);
    assert.match(source, /withApiHandler/);
  });
});
