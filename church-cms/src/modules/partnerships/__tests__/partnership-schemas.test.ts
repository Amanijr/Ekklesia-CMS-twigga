import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createPartnershipBodySchema,
  decideContributionBodySchema,
  decidePartnershipBodySchema,
  ministryAggregateQuerySchema,
} from '../schemas.ts';
import { DEFAULT_AGGREGATE_MIN_PARTNERS } from '../constants.ts';

describe('partnership schemas', () => {
  it('accepts monthly partnership create', () => {
    const parsed = createPartnershipBodySchema.parse({
      organisationalUnitId: '11111111-1111-4111-8111-111111111111',
      amountMinor: 5000000,
      frequency: 'monthly',
      startsOn: '2026-03-01',
    });
    assert.equal(parsed.frequency, 'monthly');
  });

  it('requires customIntervalDays for custom frequency', () => {
    assert.throws(() =>
      createPartnershipBodySchema.parse({
        organisationalUnitId: '11111111-1111-4111-8111-111111111111',
        amountMinor: 1000,
        frequency: 'custom',
        startsOn: '2026-03-01',
      }),
    );
  });

  it('accepts approve decide body', () => {
    const parsed = decidePartnershipBodySchema.parse({ action: 'approve' });
    assert.equal(parsed.action, 'approve');
  });

  it('accepts contribution verify', () => {
    const parsed = decideContributionBodySchema.parse({ action: 'verify' });
    assert.equal(parsed.action, 'verify');
  });

  it('accepts verify with optional posting overrides', () => {
    const parsed = decideContributionBodySchema.parse({
      action: 'verify',
      incomeAccountId: '11111111-1111-4111-8111-111111111111',
      depositAccountId: '22222222-2222-4222-8222-222222222222',
      dueItemId: '33333333-3333-4333-8333-333333333333',
    });
    assert.equal(parsed.action, 'verify');
    assert.ok(parsed.incomeAccountId);
  });

  it('requires reason on reject', () => {
    assert.throws(() => decideContributionBodySchema.parse({ action: 'reject' }));
  });

  it('requires organisationalUnitId for aggregates', () => {
    assert.throws(() => ministryAggregateQuerySchema.parse({}));
  });

  it('defaults aggregate privacy floor to 3', () => {
    assert.equal(DEFAULT_AGGREGATE_MIN_PARTNERS, 3);
  });
});
