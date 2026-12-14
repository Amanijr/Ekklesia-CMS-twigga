import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTtlCache } from '../ttl-cache';

describe('createTtlCache', () => {
  it('returns a value within TTL and misses after expiry', async () => {
    const cache = createTtlCache<string>(20);
    cache.set('k', 'v');
    assert.equal(cache.get('k'), 'v');
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(cache.get('k'), undefined);
  });
});
