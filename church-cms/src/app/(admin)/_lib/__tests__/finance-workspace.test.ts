import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CHIEF_FINANCIAL_STEWARD_PERMISSIONS,
  FINANCE_OFFICER_PERMISSIONS,
  MEMBER_ROLE_PERMISSIONS,
  CHURCH_ADMINISTRATOR_PERMISSIONS,
  MINISTRY_LEADER_PERMISSIONS,
  PASTORAL_LEADERSHIP_PERMISSIONS,
  SENIOR_PASTOR_PERMISSIONS,
} from '@/modules/platform-ops/role-bootstrap';
import {
  isFinanceWorkspace,
  isFinanceWorkspaceRoute,
} from '../finance-workspace.ts';

describe('isFinanceWorkspace', () => {
  it('is on for finance officer and chief financial steward templates', () => {
    assert.equal(isFinanceWorkspace(FINANCE_OFFICER_PERMISSIONS), true);
    assert.equal(isFinanceWorkspace(CHIEF_FINANCIAL_STEWARD_PERMISSIONS), true);
  });

  it('stays on when the finance officer is also a member', () => {
    assert.equal(
      isFinanceWorkspace([...FINANCE_OFFICER_PERMISSIONS, ...MEMBER_ROLE_PERMISSIONS]),
      true,
    );
  });

  it('is off for non-finance leadership roles', () => {
    for (const perms of [
      SENIOR_PASTOR_PERMISSIONS,
      PASTORAL_LEADERSHIP_PERMISSIONS,
      MINISTRY_LEADER_PERMISSIONS,
    ]) {
      assert.equal(isFinanceWorkspace(perms), false);
    }
  });

  it('keeps church administrator on the full nav, not finance-only', () => {
    assert.equal(isFinanceWorkspace(CHURCH_ADMINISTRATOR_PERMISSIONS), false);
  });

  it('turns off as soon as a finance user gains a non-finance permission', () => {
    assert.equal(
      isFinanceWorkspace([...FINANCE_OFFICER_PERMISSIONS, 'memberships:read']),
      false,
    );
    assert.equal(
      isFinanceWorkspace([...FINANCE_OFFICER_PERMISSIONS, 'exports:run']),
      false,
    );
  });

  it('is off without any finance permission', () => {
    assert.equal(isFinanceWorkspace([]), false);
    assert.equal(isFinanceWorkspace(MEMBER_ROLE_PERMISSIONS), false);
  });
});

describe('isFinanceWorkspaceRoute', () => {
  it('allows finance, approvals, reports and audit only', () => {
    for (const path of [
      '/admin/finance',
      '/admin/finance/offerings',
      '/admin/approvals',
      '/admin/reports?report=R-FIN-01',
      '/admin/audit',
    ]) {
      assert.equal(isFinanceWorkspaceRoute(path), true, path);
    }
    for (const path of [
      '/admin/dashboard',
      '/admin/people',
      '/admin/church-profile',
      '/admin/financeX',
      '/admin',
    ]) {
      assert.equal(isFinanceWorkspaceRoute(path), false, path);
    }
  });
});
