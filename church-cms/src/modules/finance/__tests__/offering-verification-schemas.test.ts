import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createOfferingBodySchema,
  listOfferingsQuerySchema,
  offeringSummaryQuerySchema,
  rejectOfferingBodySchema,
} from '../schemas.ts';

describe('offering verification schemas', () => {
  it('accepts richer income create fields', () => {
    const parsed = createOfferingBodySchema.parse({
      serviceDate: '2026-03-01',
      amountMinor: 10000,
      paymentMethod: 'mobile_money',
      reference: 'MPESA-1',
      personId: '11111111-1111-4111-8111-111111111111',
      categoryId: '22222222-2222-4222-8222-222222222222',
      financialAccountId: '33333333-3333-4333-8333-333333333333',
    });
    assert.equal(parsed.paymentMethod, 'mobile_money');
    assert.equal(parsed.reference, 'MPESA-1');
  });

  it('rejects unknown payment method', () => {
    assert.throws(() =>
      createOfferingBodySchema.parse({
        serviceDate: '2026-03-01',
        amountMinor: 10000,
        paymentMethod: 'crypto',
      }),
    );
  });

  it('filters offerings by status', () => {
    const parsed = listOfferingsQuerySchema.parse({ status: 'recorded' });
    assert.equal(parsed.status, 'recorded');
  });

  it('requires serviceDate for daily summary', () => {
    assert.throws(() => offeringSummaryQuerySchema.parse({}));
    const parsed = offeringSummaryQuerySchema.parse({
      serviceDate: '2026-03-01',
    });
    assert.equal(parsed.serviceDate, '2026-03-01');
  });

  it('accepts optional reject reason', () => {
    const parsed = rejectOfferingBodySchema.parse({ reason: 'Count mismatch' });
    assert.equal(parsed.reason, 'Count mismatch');
    assert.deepEqual(rejectOfferingBodySchema.parse({}), {});
  });
});
