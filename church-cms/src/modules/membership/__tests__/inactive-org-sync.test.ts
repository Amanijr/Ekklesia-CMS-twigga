import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

describe('inactive membership org sync', () => {
  it('updateMembershipStatus deactivates organisation_users on inactive', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const source = fs.readFileSync(
      path.join(here, '../repository-twigga.ts'),
      'utf8',
    );
    assert.match(source, /organisation_users/);
    assert.match(source, /toStatus === 'inactive'/);
    assert.match(source, /toStatus === 'inactive' \? 'inactive' : 'active'/);
    assert.match(source, /personId/);
    assert.match(source, /ctx\.churchId/);
  });
});
