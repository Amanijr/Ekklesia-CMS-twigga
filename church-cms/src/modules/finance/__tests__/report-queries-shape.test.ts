import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseCsv } from '@/modules/imports/csv';

describe('bank CSV shape for import', () => {
  it('parses date/amount/description headers', () => {
    const rows = parseCsv(
      'Date,Amount,Description,Reference\n2026-03-01,1500.00,Offering deposit,REF1\n2026-03-02,-200.00,Bank fee,FEE1\n',
    );
    assert.equal(rows.length, 2);
    assert.equal(rows[0]!.Date, '2026-03-01');
    assert.equal(rows[0]!.Amount, '1500.00');
    assert.equal(rows[1]!.Description, 'Bank fee');
  });
});
