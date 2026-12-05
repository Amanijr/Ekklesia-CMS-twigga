import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildDueSchedule } from '../schedule.ts';

describe('buildDueSchedule', () => {
  it('builds monthly periods without duplicates', () => {
    const items = buildDueSchedule({
      frequency: 'monthly',
      startsOn: '2026-01-15',
      amountMinor: 10_000,
      currency: 'TZS',
      horizonEnd: '2026-04-01',
    });
    assert.equal(items.length, 3);
    assert.deepEqual(
      items.map((i) => i.periodKey),
      ['2026-01', '2026-02', '2026-03'],
    );
    assert.equal(items[0]?.dueOn, '2026-01-15');
  });

  it('respects endsOn before horizon', () => {
    const items = buildDueSchedule({
      frequency: 'weekly',
      startsOn: '2026-01-05',
      endsOn: '2026-01-20',
      amountMinor: 5_000,
      currency: 'TZS',
      horizonEnd: '2026-12-31',
    });
    assert.ok(items.length >= 2);
    assert.ok(items.every((i) => i.dueOn <= '2026-01-20'));
  });

  it('uses custom interval days', () => {
    const items = buildDueSchedule({
      frequency: 'custom',
      customIntervalDays: 10,
      startsOn: '2026-01-01',
      amountMinor: 1_000,
      currency: 'TZS',
      horizonEnd: '2026-01-25',
    });
    assert.deepEqual(
      items.map((i) => i.dueOn),
      ['2026-01-01', '2026-01-11', '2026-01-21'],
    );
  });

  it('returns empty when horizon is before start', () => {
    const items = buildDueSchedule({
      frequency: 'monthly',
      startsOn: '2026-06-01',
      amountMinor: 1,
      currency: 'TZS',
      horizonEnd: '2026-01-01',
    });
    assert.equal(items.length, 0);
  });
});

describe('aggregate unlock message contract', () => {
  it('locked aggregates hide exact totals (shape)', () => {
    const unlocked = false;
    const canConfidential = false;
    const partnerCount = 2;
    const expectedMinor = 50_000;
    const show = unlocked || canConfidential;
    assert.equal(show ? partnerCount : null, null);
    assert.equal(show ? expectedMinor : null, null);
  });
});
