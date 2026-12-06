import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createAccountTransferBodySchema,
  listAccountTransfersQuerySchema,
} from '../schemas.ts';

describe('account transfer schemas', () => {
  it('accepts a transfer between two accounts', () => {
    const parsed = createAccountTransferBodySchema.parse({
      fromFinancialAccountId: '11111111-1111-4111-8111-111111111111',
      toFinancialAccountId: '22222222-2222-4222-8222-222222222222',
      amountMinor: 50000,
      transferDate: '2026-03-01',
      reference: 'TT-1',
    });
    assert.equal(parsed.amountMinor, 50000);
    assert.equal(parsed.reference, 'TT-1');
  });

  it('rejects same from and to account', () => {
    assert.throws(() =>
      createAccountTransferBodySchema.parse({
        fromFinancialAccountId: '11111111-1111-4111-8111-111111111111',
        toFinancialAccountId: '11111111-1111-4111-8111-111111111111',
        amountMinor: 1000,
        transferDate: '2026-03-01',
      }),
    );
  });

  it('filters transfers by status', () => {
    const parsed = listAccountTransfersQuerySchema.parse({ status: 'posted' });
    assert.equal(parsed.status, 'posted');
  });
});
