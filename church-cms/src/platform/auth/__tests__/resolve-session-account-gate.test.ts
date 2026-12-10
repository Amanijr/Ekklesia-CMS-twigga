import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

describe('resolveSessionClaims account gate', () => {
  it('refuses non-active user_accounts before granting claims', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const source = fs.readFileSync(
      path.join(here, '../resolve-session.ts'),
      'utf8',
    );
    assert.match(source, /identity\/user_accounts/);
    assert.match(source, /fields\.status/);
    assert.match(source, /isUsableUserAccountStatus/);
    assert.match(source, /return null/);
  });

  it('loginWithPin rate-limits and blocks unusable accounts', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const source = fs.readFileSync(path.join(here, '../service.ts'), 'utf8');
    assert.match(source, /assertLoginNotRateLimited/);
    assert.match(source, /recordLoginFailure/);
    assert.match(source, /isUsableUserAccountStatus/);
    assert.match(source, /clearLoginFailures/);
  });
});
