import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  assertValidMemberPin,
  generateMemberPin,
} from '../provision-credentials.ts';

describe('member PIN helpers', () => {
  it('accepts 4–8 digit PINs', () => {
    assert.doesNotThrow(() => assertValidMemberPin('1234'));
    assert.doesNotThrow(() => assertValidMemberPin('12345678'));
  });

  it('rejects non-digit or wrong-length PINs', () => {
    assert.throws(() => assertValidMemberPin('12'));
    assert.throws(() => assertValidMemberPin('123456789'));
    assert.throws(() => assertValidMemberPin('12ab56'));
  });

  it('generates a six-digit PIN', () => {
    const pin = generateMemberPin();
    assert.match(pin, /^\d{6}$/);
  });
});
