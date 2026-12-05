import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dueItemStatusFromApplied } from '../allocation.ts';

describe('dueItemStatusFromApplied', () => {
  it('stays open with zero applied', () => {
    assert.equal(dueItemStatusFromApplied(10_000, 0), 'open');
  });

  it('marks partial when under expected', () => {
    assert.equal(dueItemStatusFromApplied(10_000, 4_000), 'partial');
  });

  it('marks paid at exact expected', () => {
    assert.equal(dueItemStatusFromApplied(10_000, 10_000), 'paid');
  });

  it('marks paid when over-applied (overage still paid, not silent new due)', () => {
    assert.equal(dueItemStatusFromApplied(10_000, 12_500), 'paid');
  });
});
