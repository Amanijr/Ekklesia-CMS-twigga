import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { shouldCreateAdminMembership } from '../ensure-admin-membership.ts';

describe('shouldCreateAdminMembership', () => {
  it('does not create a membership for the member role', () => {
    assert.equal(
      shouldCreateAdminMembership({
        roleCode: 'member',
        personId: 'p1',
        hasExistingMembership: false,
      }),
      false,
    );
  });

  it('does not duplicate an existing membership', () => {
    assert.equal(
      shouldCreateAdminMembership({
        roleCode: 'senior_pastor',
        personId: 'p1',
        hasExistingMembership: true,
      }),
      false,
    );
  });

  it('does not invent membership without a person record', () => {
    assert.equal(
      shouldCreateAdminMembership({
        roleCode: 'treasurer',
        personId: null,
        hasExistingMembership: false,
      }),
      false,
    );
  });

  it('creates one membership when an admin role is assigned to a person without one', () => {
    assert.equal(
      shouldCreateAdminMembership({
        roleCode: 'senior_pastor',
        personId: 'p1',
        hasExistingMembership: false,
      }),
      true,
    );
  });
});