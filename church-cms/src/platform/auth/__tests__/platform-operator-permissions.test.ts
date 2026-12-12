import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { hasPlatformPermission, type PlatformCtx } from '../ctx.ts';
import { resolveStoredOperatorPermissions } from '../platform-operator.ts';
import { addOperatorBodySchema } from '@/modules/platform-ops/schemas.ts';

function ctx(permissions: string[]): PlatformCtx {
  return {
    actor: { userAccountId: 'op-1' },
    requestId: 'req-1',
    locale: 'en',
    platformPermissions: new Set(permissions),
    isPlatformOperator: true,
  };
}

describe('resolveStoredOperatorPermissions', () => {
  it('grants nothing when persisted permissions are empty', () => {
    assert.deepEqual(resolveStoredOperatorPermissions([]), []);
  });

  it('grants nothing when persisted permissions are missing', () => {
    assert.deepEqual(resolveStoredOperatorPermissions(undefined), []);
    assert.deepEqual(resolveStoredOperatorPermissions(null), []);
  });

  it('keeps explicitly assigned permissions unchanged', () => {
    assert.deepEqual(
      resolveStoredOperatorPermissions([
        'platform:accounts_read',
        'platform:audit_read',
      ]),
      ['platform:accounts_read', 'platform:audit_read'],
    );
  });

  it('keeps an explicit platform:admin grant', () => {
    const permissions = resolveStoredOperatorPermissions(['platform:admin']);
    assert.deepEqual(permissions, ['platform:admin']);
    assert.equal(
      hasPlatformPermission(ctx(permissions), 'platform:accounts_write'),
      true,
    );
  });

  it('does not treat an empty list as administrator access', () => {
    const permissions = resolveStoredOperatorPermissions([]);
    assert.equal(hasPlatformPermission(ctx(permissions), 'platform:admin'), false);
    assert.equal(hasPlatformPermission(ctx(permissions), 'platform:read'), false);
  });

  it('still appends break-glass grants without inventing a base catalogue', () => {
    assert.deepEqual(
      resolveStoredOperatorPermissions([], ['platform:audit_read']),
      ['platform:audit_read'],
    );
  });
});

describe('addOperatorBodySchema', () => {
  it('rejects omitted permissions', () => {
    assert.equal(
      addOperatorBodySchema.safeParse({ email: 'ops@example.com' }).success,
      false,
    );
  });

  it('accepts an explicit empty list', () => {
    const parsed = addOperatorBodySchema.parse({
      email: 'ops@example.com',
      permissions: [],
    });
    assert.deepEqual(parsed.permissions, []);
  });

  it('accepts an explicit catalogue permission and rejects unknown codes', () => {
    const parsed = addOperatorBodySchema.parse({
      email: 'ops@example.com',
      permissions: ['platform:accounts_read'],
    });
    assert.deepEqual(parsed.permissions, ['platform:accounts_read']);
    assert.equal(
      addOperatorBodySchema.safeParse({
        email: 'ops@example.com',
        permissions: ['platform:not_a_permission'],
      }).success,
      false,
    );
  });

  it('does not inject platform:admin when it is not supplied', () => {
    const parsed = addOperatorBodySchema.parse({
      email: 'ops@example.com',
      permissions: ['platform:read'],
    });
    assert.equal(parsed.permissions.includes('platform:admin'), false);
  });
});
