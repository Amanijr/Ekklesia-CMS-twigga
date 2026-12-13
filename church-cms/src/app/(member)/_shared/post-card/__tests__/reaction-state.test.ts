import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { nextReactionState } from '../reaction-state.ts';

describe('nextReactionState', () => {
  it('tap: null → amen', () => {
    assert.equal(nextReactionState(null, { type: 'tap' }), 'amen');
  });

  it('tap: any → null', () => {
    assert.equal(nextReactionState('amen', { type: 'tap' }), null);
    assert.equal(nextReactionState('thankful', { type: 'tap' }), null);
  });

  it('pick: different code → that code', () => {
    assert.equal(
      nextReactionState('amen', { type: 'pick', code: 'thankful' }),
      'thankful',
    );
    assert.equal(
      nextReactionState(null, { type: 'pick', code: 'inspired' }),
      'inspired',
    );
  });

  it('pick: same code → null', () => {
    assert.equal(
      nextReactionState('encouraging', { type: 'pick', code: 'encouraging' }),
      null,
    );
  });

  it('pick: like toggles independently of amen', () => {
    assert.equal(nextReactionState(null, { type: 'pick', code: 'like' }), 'like');
    assert.equal(nextReactionState('like', { type: 'pick', code: 'like' }), null);
    assert.equal(nextReactionState('like', { type: 'pick', code: 'amen' }), 'amen');
  });
});
