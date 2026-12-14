import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  classifyAppPlane,
  decideDomainAccess,
  hasChurchAdminRoleFromCodes,
  memberPermissionsOnly,
  planeAllowsPagePath,
} from '../app-plane.ts';

describe('classifyAppPlane', () => {
  it('maps production hostnames', () => {
    assert.equal(classifyAppPlane('ekklessia.app'), 'member');
    assert.equal(classifyAppPlane('admin.ekklessia.app'), 'church_admin');
    assert.equal(classifyAppPlane('platformadmin.ekklessia.app'), 'platform');
  });

  it('treats localhost as unrestricted (path-based)', () => {
    assert.equal(classifyAppPlane('localhost'), 'unrestricted');
  });
});

describe('planeAllowsPagePath', () => {
  it('allows public attendance check-in on every production host', () => {
    for (const plane of ['member', 'church_admin', 'platform'] as const) {
      assert.equal(planeAllowsPagePath(plane, '/check-in'), true);
    }
    assert.equal(planeAllowsPagePath('church_admin', '/check-in-private'), false);
  });

  it('keeps shells isolated on production planes', () => {
    assert.equal(planeAllowsPagePath('member', '/home'), true);
    assert.equal(planeAllowsPagePath('member', '/admin/dashboard'), false);
    assert.equal(planeAllowsPagePath('member', '/platform'), false);
    assert.equal(planeAllowsPagePath('church_admin', '/admin/people'), true);
    assert.equal(
      planeAllowsPagePath('church_admin', '/preview/abcTokenValue'),
      true,
    );
    assert.equal(planeAllowsPagePath('church_admin', '/p/content-id'), true);
    assert.equal(planeAllowsPagePath('church_admin', '/home'), false);
    assert.equal(planeAllowsPagePath('platform', '/platform/analytics'), true);
    assert.equal(planeAllowsPagePath('platform', '/admin/dashboard'), false);
  });
});

describe('decideDomainAccess — required scenarios', () => {
  const member = {
    authenticated: true,
    sessionValid: true,
    isPlatformOperator: false,
    hasChurchMembership: true,
    hasChurchAdminRole: false,
  };
  const churchAdmin = {
    ...member,
    hasChurchAdminRole: true,
  };
  const platformWithMembership = {
    authenticated: true,
    sessionValid: true,
    isPlatformOperator: true,
    hasChurchMembership: true,
    hasChurchAdminRole: false,
  };
  const platformNoMembership = {
    ...platformWithMembership,
    hasChurchMembership: false,
  };

  it('ordinary member opens Member Side — allowed', () => {
    assert.equal(decideDomainAccess({ plane: 'member', ...member }), 'allow');
  });

  it('ordinary member opens Church Admin — denied', () => {
    assert.equal(
      decideDomainAccess({ plane: 'church_admin', ...member }),
      'deny',
    );
  });

  it('ordinary member opens Platform Admin — denied', () => {
    assert.equal(decideDomainAccess({ plane: 'platform', ...member }), 'deny');
  });

  it('church administrator opens Member Side — allowed', () => {
    assert.equal(
      decideDomainAccess({ plane: 'member', ...churchAdmin }),
      'allow',
    );
  });

  it('church administrator opens Church Admin — allowed', () => {
    assert.equal(
      decideDomainAccess({ plane: 'church_admin', ...churchAdmin }),
      'allow',
    );
  });

  it('church administrator opens Platform Admin — denied', () => {
    assert.equal(
      decideDomainAccess({ plane: 'platform', ...churchAdmin }),
      'deny',
    );
  });

  it('platform administrator with church membership opens Member Side — allowed', () => {
    assert.equal(
      decideDomainAccess({ plane: 'member', ...platformWithMembership }),
      'allow',
    );
  });

  it('platform administrator without church membership — no automatic membership', () => {
    assert.equal(
      decideDomainAccess({ plane: 'member', ...platformNoMembership }),
      'no_membership',
    );
  });

  it('platform administrator opens Platform Admin — allowed', () => {
    assert.equal(
      decideDomainAccess({ plane: 'platform', ...platformWithMembership }),
      'allow',
    );
  });

  it('platform administrator opens Church Admin without a church role — denied', () => {
    assert.equal(
      decideDomainAccess({ plane: 'church_admin', ...platformWithMembership }),
      'deny',
    );
  });

  it('platform administrator with a separate church admin role — allowed only that church', () => {
    assert.equal(
      decideDomainAccess({
        plane: 'church_admin',
        ...platformWithMembership,
        hasChurchAdminRole: true,
        sessionChurchId: 'church-a',
        requestedChurchId: 'church-a',
      }),
      'allow',
    );
    assert.equal(
      decideDomainAccess({
        plane: 'church_admin',
        ...platformWithMembership,
        hasChurchAdminRole: true,
        sessionChurchId: 'church-a',
        requestedChurchId: 'church-b',
      }),
      'deny',
    );
  });

  it('unauthenticated or invalid session — sign in', () => {
    assert.equal(
      decideDomainAccess({
        plane: 'member',
        authenticated: false,
        sessionValid: false,
        isPlatformOperator: false,
        hasChurchMembership: false,
        hasChurchAdminRole: false,
      }),
      'sign_in',
    );
    assert.equal(
      decideDomainAccess({
        plane: 'platform',
        authenticated: true,
        sessionValid: false,
        isPlatformOperator: true,
        hasChurchMembership: false,
        hasChurchAdminRole: false,
      }),
      'sign_in',
    );
  });
});

describe('hasChurchAdminRoleFromCodes', () => {
  it('does not treat member-only or platform-only as church admin', () => {
    assert.equal(hasChurchAdminRoleFromCodes(['member']), false);
    assert.equal(hasChurchAdminRoleFromCodes(['senior_pastor']), true);
  });
});

describe('memberPermissionsOnly', () => {
  it('strips administrative permissions on the member plane', () => {
    assert.deepEqual(
      memberPermissionsOnly(
        ['events:read', 'people:create', 'funds:write'],
        ['events:read', 'directory:read'],
      ),
      ['events:read'],
    );
  });
});
