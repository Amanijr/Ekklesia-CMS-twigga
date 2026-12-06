import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildStatementLines,
  dateInPeriod,
  daysInclusive,
  STATEMENT_MAX_SPAN_DAYS,
  totalsByCurrency,
  validateStatementPeriod,
} from '../statement-calc.ts';
import { buildStatementPdf } from '../statement-pdf.ts';
import type { StatementSnapshot } from '../statement-types.ts';

describe('validateStatementPeriod', () => {
  it('accepts the full 2026 calendar year', () => {
    const result = validateStatementPeriod('2026-01-01', '2026-12-31');
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.days, 365);
      assert.ok(result.days <= STATEMENT_MAX_SPAN_DAYS);
    }
  });

  it('rejects inverted ranges', () => {
    const result = validateStatementPeriod('2026-06-01', '2026-01-01');
    assert.equal(result.ok, false);
  });

  it('rejects spans beyond max days', () => {
    const result = validateStatementPeriod('2025-01-01', '2026-12-31');
    assert.equal(result.ok, false);
  });
});

describe('buildStatementLines', () => {
  it('includes only in-period official gifts and separates currencies', () => {
    const lines = buildStatementLines({
      periodFrom: '2026-01-01',
      periodTo: '2026-12-31',
      offerings: [
        {
          id: 'o1',
          serviceDate: '2026-03-15',
          amountMinor: 50_000_00,
          currency: 'TZS',
          categoryCode: 'TITHE',
          categoryName: 'Tithes',
        },
        {
          id: 'o2',
          serviceDate: '2025-12-31',
          amountMinor: 10_000_00,
          currency: 'TZS',
          categoryCode: 'TITHE',
          categoryName: 'Tithes',
        },
        {
          id: 'o3',
          serviceDate: '2026-04-01',
          amountMinor: 25_00,
          currency: 'USD',
          categoryCode: 'DONATION',
          categoryName: 'Donations',
        },
      ],
      partnershipContributions: [
        {
          id: 'c1',
          paidOn: '2026-05-01',
          amountMinor: 20_000_00,
          currency: 'TZS',
        },
        {
          id: 'c2',
          paidOn: '2027-01-01',
          amountMinor: 1_000_00,
          currency: 'TZS',
        },
      ],
      projectContributions: [
        {
          id: 'p1',
          contributedOn: '2026-06-01',
          amountMinor: 15_000_00,
          currency: 'TZS',
          projectName: 'Sanctuary roof',
          projectCode: 'BLDG-1',
        },
        {
          id: 'p2',
          contributedOn: '2025-01-01',
          amountMinor: 5_000_00,
          currency: 'TZS',
          projectName: 'Old',
          projectCode: 'OLD',
        },
      ],
    });

    assert.equal(lines.length, 4);
    assert.ok(lines.every((l) => dateInPeriod(l.date, '2026-01-01', '2026-12-31')));
    assert.ok(lines.some((l) => l.kind === 'tithe'));
    assert.ok(lines.some((l) => l.kind === 'partnership'));
    assert.ok(lines.some((l) => l.kind === 'project_contribution'));
    assert.ok(lines.some((l) => l.kind === 'other_gift' && l.currency === 'USD'));

    const totals = totalsByCurrency(lines);
    assert.equal(totals.length, 2);
    const tzs = totals.find((t) => t.currency === 'TZS');
    const usd = totals.find((t) => t.currency === 'USD');
    assert.equal(tzs?.totalMinor, 85_000_00);
    assert.equal(usd?.totalMinor, 25_00);
  });

  it('never invents lines from empty inputs', () => {
    const lines = buildStatementLines({
      periodFrom: '2026-01-01',
      periodTo: '2026-01-31',
      offerings: [],
      partnershipContributions: [],
      projectContributions: [],
    });
    assert.equal(lines.length, 0);
    assert.equal(totalsByCurrency(lines).length, 0);
  });
});

describe('daysInclusive', () => {
  it('counts inclusive endpoints', () => {
    assert.equal(daysInclusive('2026-01-01', '2026-01-01'), 1);
    assert.equal(daysInclusive('2026-01-01', '2026-01-02'), 2);
  });
});

describe('buildStatementPdf', () => {
  it('emits a PDF for a 2026 snapshot', async () => {
    const snapshot: StatementSnapshot = {
      periodFrom: '2026-01-01',
      periodTo: '2026-12-31',
      memberDisplayName: 'Test Member',
      memberCode: 'MEM-000001',
      churchName: 'Test Church',
      lines: [
        {
          date: '2026-02-01',
          kind: 'tithe',
          label: 'Tithe',
          amountMinor: 10000,
          currency: 'TZS',
          sourceType: 'offering',
          sourceId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        },
      ],
      totals: [{ currency: 'TZS', totalMinor: 10000, count: 1 }],
      generatedAt: '2026-06-01T12:00:00.000Z',
    };
    const bytes = await buildStatementPdf(snapshot);
    assert.ok(bytes.byteLength > 100);
    const head = Buffer.from(bytes.slice(0, 5)).toString('utf8');
    assert.equal(head, '%PDF-');
  });
});
