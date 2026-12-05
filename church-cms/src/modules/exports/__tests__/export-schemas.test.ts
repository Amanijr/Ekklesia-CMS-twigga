import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createExportBodySchema } from '../schemas.ts';
import { EXPORT_KINDS } from '../constants.ts';

describe('export schemas', () => {
  it('lists finance pack kinds', () => {
    assert.ok(EXPORT_KINDS.includes('finance_expenses'));
    assert.ok(EXPORT_KINDS.includes('finance_journals'));
    assert.ok(EXPORT_KINDS.includes('finance_pledges'));
    assert.ok(EXPORT_KINDS.includes('finance_trial_balance'));
    assert.ok(EXPORT_KINDS.includes('finance_partnership_contributions'));
    assert.ok(EXPORT_KINDS.includes('finance_giving_queries'));
  });

  it('requires range for finance journal export', () => {
    assert.throws(() =>
      createExportBodySchema.parse({ kind: 'finance_journals', format: 'csv' }),
    );
    const parsed = createExportBodySchema.parse({
      kind: 'finance_journals',
      format: 'csv',
      from: '2026-01-01',
      to: '2026-03-31',
    });
    assert.equal(parsed.kind, 'finance_journals');
  });

  it('allows people without a date range', () => {
    const parsed = createExportBodySchema.parse({ kind: 'people', format: 'csv' });
    assert.equal(parsed.kind, 'people');
  });
});
