import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { financeChildCollection } from '../docs-twigga';

describe('finance Twigga collection paths', () => {
  it('scopes child finance rows under the church tenant', () => {
    const churchId = 'eba8b5a9-48a4-7421-a537-2955c8c99628';
    assert.equal(
      financeChildCollection(churchId, 'journal_index'),
      `churches/${churchId}/journal_index`,
    );
    assert.equal(
      financeChildCollection(churchId, 'pledge_applications'),
      `churches/${churchId}/pledge_applications`,
    );
  });
});
