import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CHIEF_FINANCIAL_STEWARD_PERMISSIONS,
  CHURCH_ADMINISTRATOR_PERMISSIONS,
  FINANCE_OFFICER_PERMISSIONS,
  PASTORAL_LEADERSHIP_PERMISSIONS,
  SENIOR_PASTOR_PERMISSIONS,
} from '../../platform-ops/role-bootstrap.ts';

describe('SoD role templates', () => {
  it('church administrator does not approve or post finance by default', () => {
    const set = new Set(CHURCH_ADMINISTRATOR_PERMISSIONS);
    assert.equal(set.has('finance_reports:read'), true);
    assert.equal(set.has('offerings:read'), true);
    assert.equal(set.has('disbursements:approve'), false);
    assert.equal(set.has('journals:post'), false);
    assert.equal(set.has('journals:reverse'), false);
    assert.equal(set.has('roles:assign'), true);
  });

  it('finance officer can request and pay but not approve disbursements', () => {
    const set = new Set(FINANCE_OFFICER_PERMISSIONS);
    assert.equal(set.has('disbursements:request'), true);
    assert.equal(set.has('disbursements:pay'), true);
    assert.equal(set.has('disbursements:approve'), false);
    assert.equal(set.has('journals:draft'), true);
  });

  it('finance officer records income but does not verify (SoD)', () => {
    const set = new Set(FINANCE_OFFICER_PERMISSIONS);
    assert.equal(set.has('offerings:write'), true);
    assert.equal(set.has('offerings:verify'), false);
    assert.equal(set.has('budgets:approve'), false);
    assert.equal(set.has('transfers:write'), true);
    assert.equal(set.has('reconciliations:write'), true);
  });

  it('chief financial steward verifies/approves but does not record or pay by default', () => {
    const set = new Set(CHIEF_FINANCIAL_STEWARD_PERMISSIONS);
    assert.equal(set.has('offerings:verify'), true);
    assert.equal(set.has('offerings:write'), false);
    assert.equal(set.has('disbursements:approve'), true);
    assert.equal(set.has('disbursements:pay'), false);
    assert.equal(set.has('disbursements:request'), false);
    assert.equal(set.has('budgets:approve'), true);
    assert.equal(set.has('people:read_restricted'), true);
    assert.equal(set.has('partnerships:confidential_read'), true);
  });

  it('member post moderation is on senior pastor, pastoral leadership, and church admin', () => {
    assert.equal(
      new Set(SENIOR_PASTOR_PERMISSIONS).has('member_posts:moderate'),
      true,
    );
    assert.equal(
      new Set(PASTORAL_LEADERSHIP_PERMISSIONS).has('member_posts:moderate'),
      true,
    );
    assert.equal(
      new Set(CHURCH_ADMINISTRATOR_PERMISSIONS).has('member_posts:moderate'),
      true,
    );
    assert.equal(
      new Set(FINANCE_OFFICER_PERMISSIONS).has('member_posts:moderate'),
      false,
    );
  });
});
