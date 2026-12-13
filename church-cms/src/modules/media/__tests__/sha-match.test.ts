import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mediaFieldsMatchSha256 } from '../repository-twigga';

describe('mediaFieldsMatchSha256', () => {
  it('rejects a different hash even when the row is the first pastoral asset', () => {
    assert.equal(
      mediaFieldsMatchSha256(
        {
          contentSha256: 'older-photo',
          kind: 'pastoral_cover',
          deletedAt: null,
        },
        'new-photo',
        ['pastoral_cover'],
      ),
      false,
    );
  });

  it('accepts the same hash and kind', () => {
    assert.equal(
      mediaFieldsMatchSha256(
        {
          contentSha256: 'same',
          kind: 'pastoral_cover',
          deletedAt: null,
        },
        'same',
        ['pastoral_cover'],
      ),
      true,
    );
  });
});
