import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  latestSnapshotDate,
  parseGrowthReportingWindow,
  snapshotWindowDelta,
  sparklineGeometry,
  sortSnapshotPoints,
} from '../growth-series';

describe('parseGrowthReportingWindow', () => {
  it('accepts 7, 30, 60, 90', () => {
    assert.equal(parseGrowthReportingWindow(60), 60);
  });

  it('falls back to 30 for unsupported values', () => {
    assert.equal(parseGrowthReportingWindow(45), 30);
  });
});

describe('sortSnapshotPoints', () => {
  it('orders by actual snapshot dates', () => {
    const sorted = sortSnapshotPoints([
      { date: '2026-01-10', value: 3 },
      { date: '2026-01-02', value: 1 },
    ]);
    assert.deepEqual(
      sorted.map((p) => p.date),
      ['2026-01-02', '2026-01-10'],
    );
  });
});

describe('latestSnapshotDate', () => {
  it('returns null when all series are empty', () => {
    assert.equal(
      latestSnapshotDate({
        churches_total: [],
        people_total: [],
        memberships_active: [],
      }),
      null,
    );
  });

  it('uses the newest date across independent series', () => {
    assert.equal(
      latestSnapshotDate({
        churches_total: [{ date: '2026-01-01', value: 2 }],
        people_total: [{ date: '2026-01-08', value: 40 }],
        memberships_active: [],
      }),
      '2026-01-08',
    );
  });
});

describe('snapshotWindowDelta', () => {
  it('returns null for empty and single-point series', () => {
    assert.equal(snapshotWindowDelta([]), null);
    assert.equal(
      snapshotWindowDelta([{ date: '2026-01-01', value: 4 }]),
      null,
    );
  });

  it('compares first and last actual points only (sparse gaps ignored)', () => {
    const delta = snapshotWindowDelta([
      { date: '2026-01-01', value: 10 },
      { date: '2026-01-20', value: 14 },
    ]);
    assert.deepEqual(delta, {
      firstDate: '2026-01-01',
      lastDate: '2026-01-20',
      firstValue: 10,
      lastValue: 14,
      change: 4,
    });
  });
});

describe('sparklineGeometry', () => {
  const box = { width: 100, height: 40, padding: 0 };

  it('empty series has no polyline or dots', () => {
    const g = sparklineGeometry([], box);
    assert.equal(g.polyline, null);
    assert.equal(g.dots.length, 0);
  });

  it('single point is a centered dot with no polyline', () => {
    const g = sparklineGeometry([{ date: '2026-01-01', value: 5 }], box);
    assert.equal(g.polyline, null);
    assert.equal(g.dots.length, 1);
    assert.equal(g.dots[0]?.x, 50);
    assert.equal(g.dots[0]?.date, '2026-01-01');
    assert.equal(g.dots[0]?.value, 5);
  });

  it('multiple points connect actual observations only', () => {
    const g = sparklineGeometry(
      [
        { date: '2026-01-01', value: 0 },
        { date: '2026-01-15', value: 10 },
        { date: '2026-01-20', value: 10 },
      ],
      box,
    );
    assert.equal(g.dots.length, 3);
    assert.ok(g.polyline?.startsWith('M'));
    assert.equal(g.dots[0]?.x, 0);
    assert.equal(g.dots[2]?.x, 100);
  });

  it('sparse series does not insert gap dates or zero values', () => {
    const g = sparklineGeometry(
      [
        { date: '2026-01-01', value: 8 },
        { date: '2026-01-31', value: 8 },
      ],
      box,
    );
    assert.equal(g.dots.length, 2);
    assert.deepEqual(
      g.dots.map((d) => d.date),
      ['2026-01-01', '2026-01-31'],
    );
    assert.equal(g.dots[0]?.value, 8);
    assert.equal(g.dots[1]?.value, 8);
  });
});