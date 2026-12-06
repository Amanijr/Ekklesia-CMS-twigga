import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/** Mirrors updateMemberPost status gate (declined → pending). */
function canResubmit(status: string): boolean {
  return status === 'declined';
}

describe('member post resubmit rules', () => {
  it('allows only declined posts to be edited and resubmitted', () => {
    assert.equal(canResubmit('declined'), true);
    assert.equal(canResubmit('pending'), false);
    assert.equal(canResubmit('published'), false);
    assert.equal(canResubmit('removed'), false);
  });
});
