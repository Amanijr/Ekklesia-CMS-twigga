import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSupportCasesListQuery,
  parseSupportCaseStatusParam,
  sanitizeSupportCaseSearchParams,
} from '../support-cases-query';

describe('parseSupportCaseStatusParam', () => {
  it('accepts valid support case statuses', () => {
    assert.equal(parseSupportCaseStatusParam('open'), 'open');
    assert.equal(parseSupportCaseStatusParam('in_progress'), 'in_progress');
    assert.equal(parseSupportCaseStatusParam('closed'), 'closed');
  });

  it('rejects invalid values', () => {
    assert.equal(parseSupportCaseStatusParam('active'), undefined);
    assert.equal(parseSupportCaseStatusParam(''), undefined);
    assert.equal(parseSupportCaseStatusParam(null), undefined);
  });
});

describe('buildSupportCasesListQuery', () => {
  it('includes validated status in the API query', () => {
    assert.equal(
      buildSupportCasesListQuery({ status: 'waiting', limit: 50 }),
      '?limit=50&status=waiting',
    );
  });

  it('omits invalid status so it never reaches the API', () => {
    assert.equal(
      buildSupportCasesListQuery({ status: 'not-real' }),
      '?limit=50',
    );
  });

  it('returns limit-only query when unfiltered', () => {
    assert.equal(buildSupportCasesListQuery({}), '?limit=50');
  });
});

describe('sanitizeSupportCaseSearchParams', () => {
  it('strips invalid status and keeps tab', () => {
    const raw = new URLSearchParams('tab=sessions&status=open');
    assert.equal(sanitizeSupportCaseSearchParams(raw).get('status'), 'open');
    assert.equal(
      sanitizeSupportCaseSearchParams(
        new URLSearchParams('tab=sessions&status=bogus'),
      ).get('status'),
      null,
    );
    assert.equal(
      sanitizeSupportCaseSearchParams(
        new URLSearchParams('tab=sessions&status=bogus'),
      ).get('tab'),
      'sessions',
    );
  });
});