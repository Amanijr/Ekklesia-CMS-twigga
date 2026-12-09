import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Ctx } from '@/platform/auth';
import { canRunReport } from '../policies.ts';
import { FINANCE_OFFICER_PERMISSIONS } from '../../platform-ops/role-bootstrap.ts';

function ctxWith(permissions: readonly string[]): Ctx {
  return { permissions: new Set(permissions) } as unknown as Ctx;
}

const NON_FINANCE_REPORTS = [
  'R-SP-01',
  'R-SP-02',
  'R-SP-03',
  'R-SP-04',
  'R-SP-06',
  'R-ADM-01',
  'R-ADM-03',
  'R-UNIT-01',
  'R-UNIT-02',
  'R-UNIT-03',
  'R-UNIT-04',
];

const FINANCE_REPORTS = [
  'R-SP-05',
  'R-FIN-01',
  'R-FIN-02',
  'R-FIN-03',
  'R-FIN-04',
  'R-FIN-05',
  'R-FIN-06',
  'R-FIN-07',
  'R-FIN-08',
  'R-FIN-09',
  'R-FIN-10',
  'R-FIN-11',
];

describe('canRunReport', () => {
  it('lets a finance officer run finance reports only', () => {
    const ctx = ctxWith(FINANCE_OFFICER_PERMISSIONS);
    for (const id of FINANCE_REPORTS) assert.equal(canRunReport(ctx, id), true, id);
    for (const id of NON_FINANCE_REPORTS) assert.equal(canRunReport(ctx, id), false, id);
  });

  it('keeps pastoral reports for membership / attendance leadership', () => {
    const ctx = ctxWith(['memberships:read', 'finance_reports:read']);
    for (const id of [...FINANCE_REPORTS, 'R-SP-01', 'R-SP-02', 'R-ADM-01']) {
      assert.equal(canRunReport(ctx, id), true, id);
    }
  });

  it('lets attendance recorders see the attendance overview', () => {
    const ctx = ctxWith(['attendance:record', 'units:read']);
    assert.equal(canRunReport(ctx, 'R-SP-02'), true);
    assert.equal(canRunReport(ctx, 'R-SP-01'), false);
  });

  it('does not block unknown report ids (service answers "unsupported")', () => {
    assert.equal(canRunReport(ctxWith([]), 'R-XX-99'), true);
  });
});
