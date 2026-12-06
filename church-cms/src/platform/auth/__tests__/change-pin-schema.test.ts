import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { changePinBodySchema } from '../pin-schemas.ts';

describe('changePinBodySchema', () => {
  it('accepts distinct valid PINs', () => {
    assert.equal(
      changePinBodySchema.safeParse({
        currentPin: '123456',
        newPin: '654321',
      }).success,
      true,
    );
  });

  it('rejects identical current and new PIN', () => {
    assert.equal(
      changePinBodySchema.safeParse({
        currentPin: '123456',
        newPin: '123456',
      }).success,
      false,
    );
  });

  it('rejects non-digit PINs', () => {
    assert.equal(
      changePinBodySchema.safeParse({
        currentPin: '12ab',
        newPin: '654321',
      }).success,
      false,
    );
  });
});
