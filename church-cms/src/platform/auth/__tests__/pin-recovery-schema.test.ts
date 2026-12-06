import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  pinRecoveryConfirmBodySchema,
  pinRecoveryRequestBodySchema,
} from '../pin-recovery-schemas.ts';

describe('pin recovery schemas', () => {
  it('requires phone or email exclusively', () => {
    assert.equal(
      pinRecoveryRequestBodySchema.safeParse({ email: 'a@b.co' }).success,
      true,
    );
    assert.equal(
      pinRecoveryRequestBodySchema.safeParse({
        phoneE164: '+255712345678',
      }).success,
      true,
    );
    assert.equal(pinRecoveryRequestBodySchema.safeParse({}).success, false);
    assert.equal(
      pinRecoveryRequestBodySchema.safeParse({
        email: 'a@b.co',
        phoneE164: '+255712345678',
      }).success,
      false,
    );
  });

  it('validates confirm PIN and token', () => {
    assert.equal(
      pinRecoveryConfirmBodySchema.safeParse({
        token: 'x'.repeat(32),
        pin: '123456',
      }).success,
      true,
    );
    assert.equal(
      pinRecoveryConfirmBodySchema.safeParse({
        token: 'short',
        pin: '123456',
      }).success,
      false,
    );
    assert.equal(
      pinRecoveryConfirmBodySchema.safeParse({
        token: 'x'.repeat(32),
        pin: '12',
      }).success,
      false,
    );
  });
});
