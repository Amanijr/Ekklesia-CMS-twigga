import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRestrictedLikeFundType } from '../fund-guards';

describe('isRestrictedLikeFundType', () => {
  it('treats restricted and designated as protected', () => {
    assert.equal(isRestrictedLikeFundType('restricted'), true);
    assert.equal(isRestrictedLikeFundType('designated'), true);
  });

  it('allows unrestricted and unknown', () => {
    assert.equal(isRestrictedLikeFundType('unrestricted'), false);
    assert.equal(isRestrictedLikeFundType(null), false);
    assert.equal(isRestrictedLikeFundType(undefined), false);
  });
});
