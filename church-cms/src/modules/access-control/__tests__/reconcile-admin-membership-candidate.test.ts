import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  evaluateAdminMembershipReconcile,
  summarizeReconcileLines,
  type ReconcileCandidateSnapshot,
} from '../reconcile-admin-membership-candidate.ts';

const churchId = '11111111-1111-4111-8111-111111111111';
const userAccountId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const personId = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';

function base(overrides: Partial<ReconcileCandidateSnapshot> = {}): ReconcileCandidateSnapshot {
  return {
    churchId,
    userAccountId,
    hasEffectiveAdminRole: true,
    primaryAdminRoleCode: 'senior_pastor',
    organisationUser: {
      churchId,
      personId,
      status: 'active',
    },
    personExistsInChurch: true,
    membershipCount: 0,
    ...overrides,
  };
}

describe('evaluateAdminMembershipReconcile', () => {
  it('would create membership for an admin with no membership row', () => {
    const line = evaluateAdminMembershipReconcile(base());
    assert.equal(line.outcome, 'would_create');
    if (line.outcome === 'would_create') {
      assert.equal(line.personId, personId);
      assert.equal(line.roleCode, 'senior_pastor');
    }
  });

  it('satisfies when an active membership already exists', () => {
    const line = evaluateAdminMembershipReconcile(
      base({ membershipCount: 1 }),
    );
    assert.equal(line.outcome, 'satisfied');
  });

  it('fails on duplicate or conflicting membership records', () => {
    const line = evaluateAdminMembershipReconcile(
      base({ membershipCount: 2 }),
    );
    assert.equal(line.outcome, 'failed');
    if (line.outcome === 'failed') {
      assert.equal(line.reason, 'membership_conflict');
    }
  });

  it('skips when the organisation user has no person id', () => {
    const line = evaluateAdminMembershipReconcile(
      base({
        organisationUser: { churchId, personId: null, status: 'active' },
        membershipCount: 0,
        personExistsInChurch: false,
      }),
    );
    assert.equal(line.outcome, 'skipped');
    if (line.outcome === 'skipped') {
      assert.equal(line.reason, 'no_person_id');
    }
  });

  it('skips platform operators with admin role but no church organisation user', () => {
    const line = evaluateAdminMembershipReconcile(
      base({ organisationUser: null }),
    );
    assert.equal(line.outcome, 'skipped');
    if (line.outcome === 'skipped') {
      assert.equal(line.reason, 'no_organisation_user');
    }
  });

  it('skips cross-church tenant mismatch on organisation user', () => {
    const otherChurch = '22222222-2222-4222-8222-222222222222';
    const line = evaluateAdminMembershipReconcile(
      base({
        organisationUser: {
          churchId: otherChurch,
          personId,
          status: 'active',
        },
      }),
    );
    assert.equal(line.outcome, 'skipped');
    if (line.outcome === 'skipped') {
      assert.equal(line.reason, 'tenant_mismatch');
    }
  });

  it('is idempotent on repeated evaluation after membership exists', () => {
    const first = evaluateAdminMembershipReconcile(base());
    assert.equal(first.outcome, 'would_create');

    const second = evaluateAdminMembershipReconcile(
      base({ membershipCount: 1 }),
    );
    assert.equal(second.outcome, 'satisfied');

    const summary = summarizeReconcileLines([first, second], true, 1);
    assert.equal(summary.wouldCreate, 1);
    assert.equal(summary.satisfied, 1);
    assert.equal(summary.created, 0);
  });

  it('skips when person record is missing in the church tenant', () => {
    const line = evaluateAdminMembershipReconcile(
      base({ personExistsInChurch: false }),
    );
    assert.equal(line.outcome, 'skipped');
    if (line.outcome === 'skipped') {
      assert.equal(line.reason, 'person_not_found');
    }
  });
});