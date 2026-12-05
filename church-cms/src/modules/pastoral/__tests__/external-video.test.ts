import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  parseYouTubeUrl,
  youtubeThumbnailUrl,
} from '../external-video.ts';

describe('parseYouTubeUrl', () => {
  it('accepts watch, short, live, and youtu.be forms', () => {
    assert.equal(
      parseYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')?.id,
      'dQw4w9WgXcQ',
    );
    assert.equal(
      parseYouTubeUrl('https://youtu.be/dQw4w9WgXcQ')?.id,
      'dQw4w9WgXcQ',
    );
    assert.equal(
      parseYouTubeUrl('https://www.youtube.com/live/dQw4w9WgXcQ')?.id,
      'dQw4w9WgXcQ',
    );
    assert.equal(
      parseYouTubeUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ')?.id,
      'dQw4w9WgXcQ',
    );
    assert.equal(
      parseYouTubeUrl('https://m.youtube.com/watch?v=dQw4w9WgXcQ')?.id,
      'dQw4w9WgXcQ',
    );
  });

  it('rejects other hosts', () => {
    assert.equal(parseYouTubeUrl('https://vimeo.com/123'), null);
    assert.equal(parseYouTubeUrl('https://example.com/watch?v=dQw4w9WgXcQ'), null);
    assert.equal(parseYouTubeUrl('not a url'), null);
  });

  it('builds thumbnail urls', () => {
    assert.equal(
      youtubeThumbnailUrl('dQw4w9WgXcQ'),
      'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    );
  });
});
