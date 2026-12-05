import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isPastoralEditableStatus } from '../constants.ts';

describe('isPastoralEditableStatus', () => {
  it('allows draft, rejected, and unpublished', () => {
    assert.equal(isPastoralEditableStatus('draft'), true);
    assert.equal(isPastoralEditableStatus('rejected'), true);
    assert.equal(isPastoralEditableStatus('unpublished'), true);
  });

  it('blocks published and approval states', () => {
    assert.equal(isPastoralEditableStatus('pending_approval'), false);
    assert.equal(isPastoralEditableStatus('approved'), false);
    assert.equal(isPastoralEditableStatus('scheduled'), false);
    assert.equal(isPastoralEditableStatus('published'), false);
    assert.equal(isPastoralEditableStatus('archived'), false);
  });
});
