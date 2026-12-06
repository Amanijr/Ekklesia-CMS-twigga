import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { titleFromCaption } from '../prepare-media-for-upload.ts';

describe('titleFromCaption', () => {
  it('uses fallback when empty', () => {
    assert.equal(titleFromCaption('  ', 'Untitled'), 'Untitled');
  });

  it('takes the first non-empty line', () => {
    assert.equal(
      titleFromCaption('\nHello church\nMore', 'Untitled'),
      'Hello church',
    );
  });

  it('truncates long captions', () => {
    const long = 'a'.repeat(100);
    const title = titleFromCaption(long, 'Untitled');
    assert.equal(title.endsWith('…'), true);
    assert.equal(title.length, 78);
  });
});
