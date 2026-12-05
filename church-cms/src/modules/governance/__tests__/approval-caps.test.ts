import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/** Mirrors submitExpense / submitBudget auto-approve predicate (FIN-CFG-08). */
function shouldAutoApprove(
  amountMinor: number,
  capMinor: number | null,
): boolean {
  return capMinor != null && amountMinor <= capMinor;
}

describe('finance approval caps predicate', () => {
  it('never auto-approves when cap is null', () => {
    assert.equal(shouldAutoApprove(0, null), false);
    assert.equal(shouldAutoApprove(1, null), false);
  });

  it('auto-approves at or under cap', () => {
    assert.equal(shouldAutoApprove(50_000, 50_000), true);
    assert.equal(shouldAutoApprove(49_999, 50_000), true);
  });

  it('requires dual-control above cap', () => {
    assert.equal(shouldAutoApprove(50_001, 50_000), false);
  });

  it('treats zero cap as only zero-amount auto-approve', () => {
    assert.equal(shouldAutoApprove(0, 0), true);
    assert.equal(shouldAutoApprove(1, 0), false);
  });
});
