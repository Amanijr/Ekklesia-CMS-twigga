import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createAccountReconciliationBodySchema,
  listAccountReconciliationsQuerySchema,
  setReconciliationClearsBodySchema,
} from '../schemas.ts';

describe('account reconciliation schemas', () => {
  it('accepts open recon create with zero statement balance', () => {
    const parsed = createAccountReconciliationBodySchema.parse({
      financialAccountId: '11111111-1111-4111-8111-111111111111',
      statementDate: '2026-03-31',
      statementBalanceMinor: 0,
    });
    assert.equal(parsed.statementBalanceMinor, 0);
  });

  it('accepts negative statement balance (overdraft)', () => {
    const parsed = createAccountReconciliationBodySchema.parse({
      financialAccountId: '11111111-1111-4111-8111-111111111111',
      statementDate: '2026-03-31',
      statementBalanceMinor: -5000,
    });
    assert.equal(parsed.statementBalanceMinor, -5000);
  });

  it('filters by status and financial account', () => {
    const parsed = listAccountReconciliationsQuerySchema.parse({
      status: 'open',
      financialAccountId: '11111111-1111-4111-8111-111111111111',
    });
    assert.equal(parsed.status, 'open');
  });

  it('accepts clear line id list', () => {
    const parsed = setReconciliationClearsBodySchema.parse({
      journalLineIds: [
        '22222222-2222-4222-8222-222222222222',
        '33333333-3333-4333-8333-333333333333',
      ],
    });
    assert.equal(parsed.journalLineIds.length, 2);
  });
});
