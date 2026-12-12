import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyticsAuthFailuresAuditHref,
  buildPlatformAuditEventsQuery,
  parseAuditDatetimeParam,
  parseAuditOutcomeParam,
  rollingAuditWindowStartIso,
  sanitizePlatformAuditSearchParams,
} from '../platform-audit-query';

describe('parseAuditOutcomeParam', () => {
  it('accepts valid outcomes', () => {
    assert.equal(parseAuditOutcomeParam('failure'), 'failure');
  });

  it('rejects invalid outcomes', () => {
    assert.equal(parseAuditOutcomeParam('error'), undefined);
  });
});

describe('parseAuditDatetimeParam', () => {
  it('accepts ISO datetimes', () => {
    assert.equal(
      parseAuditDatetimeParam('2026-01-01T00:00:00.000Z'),
      '2026-01-01T00:00:00.000Z',
    );
  });

  it('rejects non-ISO values', () => {
    assert.equal(parseAuditDatetimeParam('2026-01-01'), undefined);
    assert.equal(parseAuditDatetimeParam('not-a-date'), undefined);
  });
});

describe('buildPlatformAuditEventsQuery', () => {
  it('includes validated outcome and datetimes', () => {
    const qs = buildPlatformAuditEventsQuery({
      outcome: 'failure',
      from: '2026-01-01T00:00:00.000Z',
      to: '2026-01-08T00:00:00.000Z',
    });
    assert.ok(qs.includes('outcome=failure'));
    assert.ok(qs.includes('from=2026-01-01T00%3A00%3A00.000Z'));
    assert.ok(qs.includes('to=2026-01-08T00%3A00%3A00.000Z'));
  });

  it('drops invalid outcome and datetimes', () => {
    const qs = buildPlatformAuditEventsQuery({
      outcome: 'bad',
      from: 'yesterday',
      to: '2026-01-08T00:00:00.000Z',
    });
    assert.ok(!qs.includes('outcome='));
    assert.ok(!qs.includes('from='));
    assert.ok(qs.includes('to=2026-01-08T00%3A00%3A00.000Z'));
  });
});

describe('sanitizePlatformAuditSearchParams', () => {
  it('keeps scope and removes invalid filters', () => {
    const next = sanitizePlatformAuditSearchParams(
      new URLSearchParams(
        'scope=tenant&outcome=failure&from=bad&to=2026-01-02T00:00:00.000Z',
      ),
    );
    assert.equal(next.get('scope'), 'tenant');
    assert.equal(next.get('outcome'), 'failure');
    assert.equal(next.get('from'), null);
    assert.equal(next.get('to'), '2026-01-02T00:00:00.000Z');
  });
});

describe('analyticsAuthFailuresAuditHref', () => {
  it('includes failure outcome and rolling window bounds', () => {
    const href = analyticsAuthFailuresAuditHref(7);
    const url = new URL(href, 'https://example.com');
    assert.equal(url.pathname, '/platform/audit');
    assert.equal(url.searchParams.get('outcome'), 'failure');
    assert.ok(parseAuditDatetimeParam(url.searchParams.get('from')));
    assert.ok(parseAuditDatetimeParam(url.searchParams.get('to')));
    const fromMs = Date.parse(url.searchParams.get('from')!);
    const expectedStart = Date.parse(rollingAuditWindowStartIso(7));
    assert.ok(Math.abs(fromMs - expectedStart) < 50);
  });
});