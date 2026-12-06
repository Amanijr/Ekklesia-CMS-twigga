import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/** Contract for `?view=summary` reaction responses (Phase D). */
function isReactionSummary(
  value: unknown,
): value is { reactionTotal: number; myReaction: string | null } {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (typeof v.reactionTotal !== 'number') return false;
  if (!(v.myReaction === null || typeof v.myReaction === 'string')) return false;
  // Must not look like the full engagement payload.
  if ('comments' in v || 'reactions' in v || 'reactionsEnabled' in v) {
    return false;
  }
  return Object.keys(v).every((k) => k === 'reactionTotal' || k === 'myReaction');
}

describe('reaction summary view contract', () => {
  it('accepts { reactionTotal, myReaction }', () => {
    assert.equal(
      isReactionSummary({ reactionTotal: 3, myReaction: 'amen' }),
      true,
    );
    assert.equal(
      isReactionSummary({ reactionTotal: 0, myReaction: null }),
      true,
    );
  });

  it('rejects full engagement payloads', () => {
    assert.equal(
      isReactionSummary({
        reactionTotal: 1,
        myReaction: 'amen',
        comments: [],
      }),
      false,
    );
    assert.equal(
      isReactionSummary({
        reactionsEnabled: true,
        reactions: { counts: {}, mine: null },
        comments: [],
      }),
      false,
    );
  });
});
