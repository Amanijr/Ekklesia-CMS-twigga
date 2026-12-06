import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PreflightWarningCode } from '../preflight.ts';

const CODES: PreflightWarningCode[] = [
  'no_cover',
  'title_truncated',
  'summary_truncated',
  'image_too_small',
  'aspect_mismatch',
  'missing_alt_text',
  'video_without_poster',
  'missing_translation',
  'empty_body',
];

describe('preflight warning codes', () => {
  it('exposes the B2 contract set', () => {
    assert.deepEqual(
      [...CODES].sort(),
      [
        'aspect_mismatch',
        'empty_body',
        'image_too_small',
        'missing_alt_text',
        'missing_translation',
        'no_cover',
        'summary_truncated',
        'title_truncated',
        'video_without_poster',
      ],
    );
  });
});
