import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createCommentBodySchema,
  moderateCommentBodySchema,
  reportCommentBodySchema,
  setReactionBodySchema,
} from '../engagement.ts';
import { PASTORAL_REACTION_CODES } from '../constants.ts';

describe('pastoral engagement schemas', () => {
  it('accepts restrained reaction codes only', () => {
    for (const reactionCode of PASTORAL_REACTION_CODES) {
      assert.equal(
        setReactionBodySchema.parse({ reactionCode }).reactionCode,
        reactionCode,
      );
    }
    assert.throws(() => setReactionBodySchema.parse({ reactionCode: 'like' }));
  });

  it('requires comment body and optional parent', () => {
    assert.throws(() => createCommentBodySchema.parse({ body: '  ' }));
    const parsed = createCommentBodySchema.parse({
      body: 'Amen — grateful for this word.',
      parentId: '01900000-0000-7000-8000-000000000001',
    });
    assert.equal(parsed.body.startsWith('Amen'), true);
  });

  it('requires a report reason', () => {
    assert.throws(() => reportCommentBodySchema.parse({ reason: 'no' }));
    assert.equal(
      reportCommentBodySchema.parse({ reason: 'Inappropriate language' })
        .reason,
      'Inappropriate language',
    );
  });

  it('accepts moderation actions', () => {
    assert.equal(
      moderateCommentBodySchema.parse({ action: 'hide' }).action,
      'hide',
    );
    assert.throws(() =>
      moderateCommentBodySchema.parse({ action: 'delete' }),
    );
  });
});
