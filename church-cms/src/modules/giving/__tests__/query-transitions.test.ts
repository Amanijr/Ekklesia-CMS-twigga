import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canTransitionFinancialQuery } from '../query-transitions.ts';
import { decideFinancialQueryBodySchema } from '../schemas.ts';

describe('canTransitionFinancialQuery', () => {
  it('allows open to review / resolve / reject', () => {
    assert.equal(canTransitionFinancialQuery('open', 'in_review'), true);
    assert.equal(canTransitionFinancialQuery('open', 'resolved'), true);
    assert.equal(canTransitionFinancialQuery('open', 'rejected'), true);
    assert.equal(canTransitionFinancialQuery('open', 'closed'), false);
  });

  it('allows review to resolve / reject / reopen', () => {
    assert.equal(canTransitionFinancialQuery('in_review', 'resolved'), true);
    assert.equal(canTransitionFinancialQuery('in_review', 'rejected'), true);
    assert.equal(canTransitionFinancialQuery('in_review', 'open'), true);
  });

  it('only closes terminal outcomes', () => {
    assert.equal(canTransitionFinancialQuery('resolved', 'closed'), true);
    assert.equal(canTransitionFinancialQuery('rejected', 'closed'), true);
    assert.equal(canTransitionFinancialQuery('closed', 'open'), false);
  });
});

describe('decideFinancialQueryBodySchema', () => {
  it('requires a note for resolve and reject', () => {
    assert.throws(() =>
      decideFinancialQueryBodySchema.parse({ action: 'resolve' }),
    );
    assert.throws(() =>
      decideFinancialQueryBodySchema.parse({ action: 'reject' }),
    );
    const ok = decideFinancialQueryBodySchema.parse({
      action: 'resolve',
      resolutionNote: 'Amount matches bank deposit.',
    });
    assert.equal(ok.action, 'resolve');
  });

  it('allows review without a note', () => {
    const ok = decideFinancialQueryBodySchema.parse({ action: 'review' });
    assert.equal(ok.action, 'review');
  });
});
