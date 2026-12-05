import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/** Mirrors bank-import amount/date helpers without DB. */
function parseAmountMinor(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').replace(/\s/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  if (cleaned.includes('.')) return Math.round(n * 100);
  return Math.trunc(n);
}

function normalizeDate(raw: string): string | null {
  const t = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) {
    const d = m[1]!.padStart(2, '0');
    const mo = m[2]!.padStart(2, '0');
    return `${m[3]}-${mo}-${d}`;
  }
  return null;
}

describe('bank import parse helpers', () => {
  it('parses major and minor amounts', () => {
    assert.equal(parseAmountMinor('1500.50'), 150050);
    assert.equal(parseAmountMinor('150050'), 150050);
    assert.equal(parseAmountMinor('-200.00'), -20000);
  });

  it('normalizes slash dates to ISO', () => {
    assert.equal(normalizeDate('2026-03-01'), '2026-03-01');
    assert.equal(normalizeDate('1/3/2026'), '2026-03-01');
    assert.equal(normalizeDate('bad'), null);
  });
});
