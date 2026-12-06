import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/** Same formula as completeAccountReconciliation / mapReconciliation. */
function differenceMinor(
  beginningBalanceMinor: number,
  clearedNetMinor: number,
  statementBalanceMinor: number,
): number {
  return beginningBalanceMinor + clearedNetMinor - statementBalanceMinor;
}

describe('reconciliation balance formula', () => {
  it('is zero when beginning + cleared net equals statement', () => {
    assert.equal(differenceMinor(100_000, 25_000, 125_000), 0);
  });

  it('detects uncleared deposits (book ahead of statement)', () => {
    assert.equal(differenceMinor(100_000, 40_000, 125_000), 15_000);
  });

  it('detects outstanding payments (statement ahead of cleared book)', () => {
    assert.equal(differenceMinor(100_000, 10_000, 125_000), -15_000);
  });

  it('allows zero beginning and zero statement', () => {
    assert.equal(differenceMinor(0, 0, 0), 0);
  });
});
