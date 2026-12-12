import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  activeSupportSessionsHref,
  buildSupportSessionsListQuery,
  isUnexpiredActiveSupportSession,
  parseSupportSessionStatusParam,
  sanitizeSupportWorkspaceSearchParams,
} from '../support-sessions-query';

describe('parseSupportSessionStatusParam', () => {
  it('accepts session statuses', () => {
    assert.equal(parseSupportSessionStatusParam('active'), 'active');
  });

  it('rejects case-only statuses', () => {
    assert.equal(parseSupportSessionStatusParam('open'), undefined);
  });
});

describe('buildSupportSessionsListQuery', () => {
  it('includes validated status', () => {
    assert.equal(
      buildSupportSessionsListQuery({ status: 'active' }),
      '?limit=50&status=active',
    );
  });

  it('omits invalid status', () => {
    assert.equal(
      buildSupportSessionsListQuery({ status: 'open' }),
      '?limit=50',
    );
  });
});

describe('sanitizeSupportWorkspaceSearchParams', () => {
  it('keeps status=active on sessions tab', () => {
    const next = sanitizeSupportWorkspaceSearchParams(
      new URLSearchParams('tab=sessions&status=active'),
    );
    assert.equal(next.get('tab'), 'sessions');
    assert.equal(next.get('status'), 'active');
  });

  it('removes status=active on cases tab', () => {
    const next = sanitizeSupportWorkspaceSearchParams(
      new URLSearchParams('status=active'),
    );
    assert.equal(next.get('status'), null);
  });

  it('keeps status=open on cases tab', () => {
    const next = sanitizeSupportWorkspaceSearchParams(
      new URLSearchParams('status=open'),
    );
    assert.equal(next.get('status'), 'open');
  });
});

describe('isUnexpiredActiveSupportSession', () => {
  it('requires active status and future expiry', () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    const past = new Date(Date.now() - 60_000).toISOString();
    assert.equal(
      isUnexpiredActiveSupportSession(
        { status: 'active', expiresAt: future },
        Date.now(),
      ),
      true,
    );
    assert.equal(
      isUnexpiredActiveSupportSession(
        { status: 'active', expiresAt: past },
        Date.now(),
      ),
      false,
    );
    assert.equal(
      isUnexpiredActiveSupportSession(
        { status: 'revoked', expiresAt: future },
        Date.now(),
      ),
      false,
    );
  });
});

describe('activeSupportSessionsHref', () => {
  it('targets sessions tab with active filter', () => {
    assert.equal(
      activeSupportSessionsHref(),
      '/platform/support?tab=sessions&status=active',
    );
  });
});