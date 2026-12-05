import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { payExpenseBodySchema } from '../schemas.ts';

describe('expense pay schemas', () => {
  it('accepts empty pay body', () => {
    assert.deepEqual(payExpenseBodySchema.parse({}), {});
  });

  it('accepts payment method and reference', () => {
    const parsed = payExpenseBodySchema.parse({
      paymentMethod: 'mobile_money',
      paymentReference: 'TX-9',
      financialAccountId: '11111111-1111-4111-8111-111111111111',
    });
    assert.equal(parsed.paymentMethod, 'mobile_money');
    assert.equal(parsed.paymentReference, 'TX-9');
  });

  it('rejects unknown payment method', () => {
    assert.throws(() =>
      payExpenseBodySchema.parse({ paymentMethod: 'crypto' }),
    );
  });
});
