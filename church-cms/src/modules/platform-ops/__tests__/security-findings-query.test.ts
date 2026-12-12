import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSecurityFindingsListQuery,
  parseFindingFilterParam,
  sanitizeFindingSearchParams,
} from '../security-findings-query';

describe('parseFindingFilterParam', () => {
  it('accepts valid status and severity values', () => {
    assert.equal(parseFindingFilterParam('status', 'open'), 'open');
    assert.equal(parseFindingFilterParam('severity', 'critical'), 'critical');
  });

  it('rejects invalid values', () => {
    assert.equal(parseFindingFilterParam('status', 'bogus'), undefined);
    assert.equal(parseFindingFilterParam('severity', 'urgent'), undefined);
    assert.equal(parseFindingFilterParam('status', ''), undefined);
    assert.equal(parseFindingFilterParam('severity', null), undefined);
  });
});

describe('buildSecurityFindingsListQuery', () => {
  it('includes only validated filters in the API query', () => {
    assert.equal(
      buildSecurityFindingsListQuery({
        status: 'open',
        severity: 'high',
        limit: 100,
      }),
      '?limit=100&status=open&severity=high',
    );
  });

  it('omits invalid filters so they never reach the API', () => {
    assert.equal(
      buildSecurityFindingsListQuery({
        status: 'not-a-status',
        severity: 'critical',
      }),
      '?limit=100&severity=critical',
    );
    assert.equal(
      buildSecurityFindingsListQuery({
        status: 'open',
        severity: 'invalid',
      }),
      '?limit=100&status=open',
    );
  });

  it('returns limit-only query when no filters', () => {
    assert.equal(buildSecurityFindingsListQuery({}), '?limit=100');
  });
});

describe('sanitizeFindingSearchParams', () => {
  it('strips invalid status and severity while keeping tab', () => {
    const raw = new URLSearchParams(
      'tab=reviews&status=open&severity=bad&foo=1',
    );
    const next = sanitizeFindingSearchParams(raw);
    assert.equal(next.get('tab'), 'reviews');
    assert.equal(next.get('status'), 'open');
    assert.equal(next.get('severity'), null);
    assert.equal(next.get('foo'), '1');
  });
});