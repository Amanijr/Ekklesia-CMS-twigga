import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  deleteDirectoryAccountBodySchema,
  listDirectoryAccountsQuerySchema,
  patchDirectoryAccountBodySchema,
  verifyDirectoryAccountBodySchema,
} from '../accounts-schemas.ts';

describe('account directory schemas', () => {
  it('accepts directory filters', () => {
    const parsed = listDirectoryAccountsQuerySchema.parse({
      q: 'verify',
      status: 'active',
      limit: '25',
    });
    assert.equal(parsed.status, 'active');
    assert.equal(parsed.limit, 25);
    assert.equal(parsed.includeDeleted, false);
  });

  it('requires a reason for status changes', () => {
    assert.equal(
      patchDirectoryAccountBodySchema.safeParse({
        status: 'frozen',
        reason: 'short',
      }).success,
      false,
    );
    assert.equal(
      patchDirectoryAccountBodySchema.safeParse({
        status: 'frozen',
        reason: 'Suspicious login activity',
      }).success,
      true,
    );
  });

  it('requires evidence for manual verification', () => {
    assert.equal(
      verifyDirectoryAccountBodySchema.safeParse({
        reason: 'Identity checked in person',
      }).success,
      false,
    );
  });

  it('requires typed confirmation for soft delete', () => {
    assert.equal(
      deleteDirectoryAccountBodySchema.safeParse({
        reason: 'Retention review completed',
        confirm: 'delete',
      }).success,
      false,
    );
    assert.equal(
      deleteDirectoryAccountBodySchema.safeParse({
        reason: 'Retention review completed',
        confirm: 'DELETE',
      }).success,
      true,
    );
  });
});
