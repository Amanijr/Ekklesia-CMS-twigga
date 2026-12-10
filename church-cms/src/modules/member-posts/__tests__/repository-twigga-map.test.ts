import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { resetEnvCache } from '../../../platform/config/env.ts';
import { churchCollection } from '../../../platform/db/tenant-docs.ts';

describe('member-posts Twigga paths', () => {
  afterEach(() => {
    resetEnvCache();
    delete process.env.DB_PROVIDER;
  });

  it('nests member_posts under churches/{churchId}', () => {
    assert.equal(
      churchCollection(
        '11111111-1111-1111-1111-111111111111',
        'member_posts',
      ),
      'churches/11111111-1111-1111-1111-111111111111/member_posts',
    );
  });

  it('defaults DB_PROVIDER away from twigga', async () => {
    resetEnvCache();
    delete process.env.DB_PROVIDER;
    const { getEnv } = await import('../../../platform/config/env.ts');
    assert.equal(getEnv().DB_PROVIDER, 'postgres');
  });
});
