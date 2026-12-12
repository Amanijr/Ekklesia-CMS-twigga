import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonitoringJobsListQuery,
  monitoringFailedMessageJobsHref,
  parseMonitoringJobStatusParam,
  sanitizeMonitoringJobSearchParams,
} from '../monitoring-jobs-query';

describe('parseMonitoringJobStatusParam', () => {
  it('accepts valid job statuses', () => {
    assert.equal(parseMonitoringJobStatusParam('failed'), 'failed');
    assert.equal(parseMonitoringJobStatusParam('queued'), 'queued');
  });

  it('rejects invalid values', () => {
    assert.equal(parseMonitoringJobStatusParam('broken'), undefined);
    assert.equal(parseMonitoringJobStatusParam(null), undefined);
  });
});

describe('buildMonitoringJobsListQuery', () => {
  it('includes validated status', () => {
    assert.equal(
      buildMonitoringJobsListQuery({ status: 'failed' }),
      '?limit=50&status=failed',
    );
  });

  it('omits invalid status', () => {
    assert.equal(
      buildMonitoringJobsListQuery({ status: 'error' }),
      '?limit=50',
    );
  });
});

describe('sanitizeMonitoringJobSearchParams', () => {
  it('preserves tab and strips bad status', () => {
    const next = sanitizeMonitoringJobSearchParams(
      new URLSearchParams('tab=jobs&status=oops'),
    );
    assert.equal(next.get('tab'), 'jobs');
    assert.equal(next.get('status'), null);
  });
});

describe('monitoringFailedMessageJobsHref', () => {
  it('targets jobs tab with failed filter', () => {
    assert.equal(
      monitoringFailedMessageJobsHref(),
      '/platform/monitoring?tab=jobs&status=failed',
    );
  });
});