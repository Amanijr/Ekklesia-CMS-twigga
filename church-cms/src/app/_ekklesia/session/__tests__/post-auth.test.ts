import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hasAdminShellAccess, sanitizeAppRedirect } from '../post-auth.ts';

describe('hasAdminShellAccess', () => {
  it('allows church administrators', () => {
    assert.equal(
      hasAdminShellAccess({ roles: [{ code: 'senior_pastor' }] }),
      true,
    );
  });

  it('denies ordinary members', () => {
    assert.equal(hasAdminShellAccess({ roles: [{ code: 'member' }] }), false);
  });

  it('does not grant church admin from platform operator status alone', () => {
    assert.equal(
      hasAdminShellAccess({
        isPlatformOperator: true,
        user: { isPlatformOperator: true },
        roles: [],
        organisationUser: null,
        church: null,
      }),
      false,
    );
  });
});

describe('sanitizeAppRedirect', () => {
  it('rejects open redirects', () => {
    assert.equal(sanitizeAppRedirect('https://evil.test/x'), null);
    assert.equal(sanitizeAppRedirect('//evil.test'), null);
    assert.equal(sanitizeAppRedirect('/home'), '/home');
  });
});