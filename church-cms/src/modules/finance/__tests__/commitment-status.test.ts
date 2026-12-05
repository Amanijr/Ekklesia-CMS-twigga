import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { commitmentStatusFromApplied } from '../mappers';

describe('commitmentStatusFromApplied', () => {
  it('keeps cancelled sticky', () => {
    assert.equal(commitmentStatusFromApplied(1000, 500, 'cancelled'), 'cancelled');
  });

  it('stays open with no applied', () => {
    assert.equal(commitmentStatusFromApplied(1000, 0, 'open'), 'open');
  });

  it('becomes partial when under amount', () => {
    assert.equal(commitmentStatusFromApplied(1000, 400, 'open'), 'partial');
  });

  it('becomes fulfilled at or above amount', () => {
    assert.equal(commitmentStatusFromApplied(1000, 1000, 'partial'), 'fulfilled');
    assert.equal(commitmentStatusFromApplied(1000, 1200, 'partial'), 'fulfilled');
  });
});
