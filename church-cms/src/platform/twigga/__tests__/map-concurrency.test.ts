import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapWithConcurrency } from '../document';

describe('mapWithConcurrency', () => {
  it('preserves order with a bounded pool', async () => {
    const seen: number[] = [];
    const out = await mapWithConcurrency(
      [1, 2, 3, 4, 5],
      async (n) => {
        seen.push(n);
        await new Promise((r) => setTimeout(r, 5 - n));
        return n * 10;
      },
      2,
    );
    assert.deepEqual(out, [10, 20, 30, 40, 50]);
    assert.equal(seen.length, 5);
  });
});
