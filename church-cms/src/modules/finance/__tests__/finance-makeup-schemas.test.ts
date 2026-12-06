import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createFinanceCategoryBodySchema,
  createFinancialAccountBodySchema,
  updateAccountBodySchema,
  updateFundBodySchema,
} from '../schemas.ts';

describe('finance makeup schemas', () => {
  it('accepts financial account create with asset link', () => {
    const parsed = createFinancialAccountBodySchema.parse({
      code: 'BANK',
      name: 'Main bank',
      kind: 'bank',
      ledgerAccountId: '11111111-1111-4111-8111-111111111111',
    });
    assert.equal(parsed.kind, 'bank');
  });

  it('rejects invalid financial account kind', () => {
    assert.throws(() =>
      createFinancialAccountBodySchema.parse({
        code: 'BANK',
        name: 'Main bank',
        kind: 'crypto',
        ledgerAccountId: '11111111-1111-4111-8111-111111111111',
      }),
    );
  });

  it('accepts income category create', () => {
    const parsed = createFinanceCategoryBodySchema.parse({
      kind: 'income',
      code: 'TITHE',
      name: 'Tithes',
      defaultAccountId: '11111111-1111-4111-8111-111111111111',
    });
    assert.equal(parsed.kind, 'income');
  });

  it('requires at least one field on fund update', () => {
    assert.throws(() => updateFundBodySchema.parse({}));
    const parsed = updateFundBodySchema.parse({ status: 'inactive' });
    assert.equal(parsed.status, 'inactive');
  });

  it('accepts account deactivate patch', () => {
    const parsed = updateAccountBodySchema.parse({ status: 'inactive' });
    assert.equal(parsed.status, 'inactive');
  });
});
