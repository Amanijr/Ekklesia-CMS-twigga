import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AppError } from '@/platform/errors/app-error.ts';
import type { PlatformCtx } from '@/platform/auth';
import {
  assertPlatformImpersonate,
  assertPlatformSupportCases,
} from '../policies.ts';
import { evaluateSupportCaseForTenant } from '../support-case-gate.ts';
import {
  enterTenantBodySchema,
} from '../schemas.ts';
import {
  enterTenantSupportBodySchema,
  startSupportSessionBodySchema,
} from '../support-schemas.ts';
import { churchPermissionsForSupportAccess } from '../support-access.ts';

const CHURCH = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const OTHER = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
const CASE_ID = 'cccccccc-dddd-4eee-8fff-000000000000';

function platformCtx(perms: string[]): PlatformCtx {
  return {
    actor: { userAccountId: 'op-1' },
    requestId: 'req-1',
    locale: 'en',
    platformPermissions: new Set(perms),
    isPlatformOperator: true,
  };
}

function assertTenantEnterAuth(ctx: PlatformCtx) {
  assertPlatformImpersonate(ctx);
  assertPlatformSupportCases(ctx);
}

describe('tenant enter authorization', () => {
  it('rejects missing support_cases even with impersonate', () => {
    assert.throws(
      () => assertTenantEnterAuth(platformCtx(['platform:impersonate_tenant'])),
      (err: unknown) => err instanceof AppError && err.status === 403,
    );
  });

  it('allows impersonate plus support_cases', () => {
    assert.doesNotThrow(() =>
      assertTenantEnterAuth(
        platformCtx([
          'platform:impersonate_tenant',
          'platform:support_cases',
        ]),
      ),
    );
  });
});

describe('enter and start session schemas require caseId', () => {
  const reason = 'Investigating failed notify delivery';

  it('rejects missing caseId on enterTenantBodySchema', () => {
    assert.equal(
      enterTenantBodySchema.safeParse({ reason }).success,
      false,
    );
  });

  it('rejects missing caseId on enterTenantSupportBodySchema', () => {
    assert.equal(
      enterTenantSupportBodySchema.safeParse({ reason }).success,
      false,
    );
  });

  it('rejects missing caseId on startSupportSessionBodySchema', () => {
    assert.equal(
      startSupportSessionBodySchema.safeParse({
        churchId: CHURCH,
        purpose: reason,
      }).success,
      false,
    );
  });

  it('accepts a valid matching payload for read-only enter', () => {
    const parsed = enterTenantBodySchema.parse({
      reason,
      caseId: CASE_ID,
    });
    assert.equal(parsed.accessLevel, 'read');
    assert.equal(parsed.caseId, CASE_ID);
    assert.ok(parsed.reason.length >= 8);
  });

  it('accepts a valid start-session payload with caseId', () => {
    const parsed = startSupportSessionBodySchema.parse({
      churchId: CHURCH,
      purpose: reason,
      caseId: CASE_ID,
    });
    assert.equal(parsed.accessLevel, 'read');
    assert.equal(parsed.caseId, CASE_ID);
  });
});

describe('evaluateSupportCaseForTenant', () => {
  it('treats a nonexistent case as not_found', () => {
    assert.deepEqual(evaluateSupportCaseForTenant(null, CHURCH), {
      ok: false,
      reason: 'not_found',
    });
  });

  it('treats a case for another church as not_found', () => {
    assert.deepEqual(
      evaluateSupportCaseForTenant(
        { churchId: OTHER, status: 'open' },
        CHURCH,
      ),
      { ok: false, reason: 'not_found' },
    );
  });

  it('rejects closed and resolved cases', () => {
    assert.deepEqual(
      evaluateSupportCaseForTenant(
        { churchId: CHURCH, status: 'closed' },
        CHURCH,
      ),
      { ok: false, reason: 'not_usable' },
    );
    assert.deepEqual(
      evaluateSupportCaseForTenant(
        { churchId: CHURCH, status: 'resolved' },
        CHURCH,
      ),
      { ok: false, reason: 'not_usable' },
    );
  });

  it('accepts a matching open case', () => {
    assert.deepEqual(
      evaluateSupportCaseForTenant(
        { churchId: CHURCH, status: 'open' },
        CHURCH,
      ),
      { ok: true },
    );
    assert.deepEqual(
      evaluateSupportCaseForTenant(
        { churchId: CHURCH, status: 'in_progress' },
        CHURCH,
      ),
      { ok: true },
    );
  });

  it('preserves read-only church permission mapping', () => {
    const perms = churchPermissionsForSupportAccess('read');
    assert.ok(perms.includes('people:read'));
    assert.ok(!perms.includes('people:update'));
    assert.ok(!perms.includes('people:read_restricted'));
    assert.ok(!perms.includes('funds:write'));
  });
});
