import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SPIRITUAL_GROWTH_CATEGORIES } from '../spiritual-growth.ts';

describe('SPIRITUAL_GROWTH_CATEGORIES', () => {
  it('includes discovery categories and private library slot', () => {
    assert.ok(SPIRITUAL_GROWTH_CATEGORIES.includes('for_you'));
    assert.ok(SPIRITUAL_GROWTH_CATEGORIES.includes('devotionals'));
    assert.ok(SPIRITUAL_GROWTH_CATEGORIES.includes('bible_verses'));
    assert.ok(SPIRITUAL_GROWTH_CATEGORIES.includes('sermons'));
    assert.ok(SPIRITUAL_GROWTH_CATEGORIES.includes('pastoral_messages'));
    assert.ok(SPIRITUAL_GROWTH_CATEGORIES.includes('programmes'));
    assert.ok(SPIRITUAL_GROWTH_CATEGORIES.includes('my_library'));
  });
});
