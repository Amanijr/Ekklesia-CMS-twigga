import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { resetEnvCache } from '../../../platform/config/env.ts';
import { churchCollection } from '../../../platform/db/tenant-docs.ts';
import { isAudienceVisibleToMember } from '../repository.ts';

describe('pastoral Twigga paths', () => {
  afterEach(() => {
    resetEnvCache();
    delete process.env.DB_PROVIDER;
  });

  it('nests pastoral_contents under churches/{churchId}', () => {
    assert.equal(
      churchCollection(
        '11111111-1111-1111-1111-111111111111',
        'pastoral_contents',
      ),
      'churches/11111111-1111-1111-1111-111111111111/pastoral_contents',
    );
  });

  it('keeps all_members audience visible', () => {
    assert.equal(
      isAudienceVisibleToMember(
        [{ audienceType: 'all_members', organisationalUnitId: null }],
        new Set(),
      ),
      true,
    );
  });
});
