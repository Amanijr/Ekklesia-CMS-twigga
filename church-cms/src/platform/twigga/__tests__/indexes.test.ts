import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

describe('Twigga church query indexes', () => {
  it('covers list and feed collections used on Home and admin', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const source = fs.readFileSync(path.join(here, '../indexes.ts'), 'utf8');
    assert.match(source, /people.*deletedAt/);
    assert.match(source, /memberships.*status/);
    assert.match(source, /member_feed.*publishedAt/);
    assert.match(source, /offerings.*serviceDate/);
    assert.match(source, /approval_requests.*status/);
    assert.match(source, /pastoral_contents.*publishedAt/);
  });
});
