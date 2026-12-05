import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isUsableUserAccountStatus } from '../account-status.ts';

describe('isUsableUserAccountStatus', () => {
  it('allows only active accounts', () => {
    assert.equal(isUsableUserAccountStatus('active'), true);
  });

  it('refuses pending and disabled (suspended-equivalent)', () => {
    assert.equal(isUsableUserAccountStatus('pending'), false);
    assert.equal(isUsableUserAccountStatus('disabled'), false);
    assert.equal(isUsableUserAccountStatus(null), false);
    assert.equal(isUsableUserAccountStatus(undefined), false);
    assert.equal(isUsableUserAccountStatus(''), false);
  });
});
