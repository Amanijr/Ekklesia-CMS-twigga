import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hashPinTwigga, verifyPinTwigga } from '../pin-hash.ts';

describe('Twigga PIN hash', () => {
  it('verifies a matching PIN and rejects a different PIN', async () => {
    const hash = await hashPinTwigga('123456');
    assert.match(hash, /^twigga-scrypt\$/);
    assert.equal(await verifyPinTwigga(hash, '123456'), true);
    assert.equal(await verifyPinTwigga(hash, '654321'), false);
  });
});
