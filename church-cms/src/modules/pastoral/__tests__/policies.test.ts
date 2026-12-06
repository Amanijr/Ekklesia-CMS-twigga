import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Ctx } from '@/platform/auth';
import {
  assertCanModeratePastoralContent,
  assertCanPublishPastoralContent,
  assertCanReadPastoralAnalytics,
  assertCanReadPastoralContent,
  assertCanSchedulePastoralContent,
  assertCanWritePastoralContent,
} from '../policies.ts';

function ctxWith(permissions: string[]): Ctx {
  return {
    requestId: 'test',
    churchId: '01900000-0000-7000-8000-000000000099',
    actor: {
      userAccountId: '01900000-0000-7000-8000-000000000098',
      personId: null,
      authMode: 'session',
    },
    permissions: new Set(permissions),
    roles: [],
  } as unknown as Ctx;
}

describe('pastoral policies', () => {
  it('allows read with pastoral_content:read', () => {
    assert.doesNotThrow(() =>
      assertCanReadPastoralContent(ctxWith(['pastoral_content:read'])),
    );
  });

  it('forbids write without write/upload', () => {
    assert.throws(() =>
      assertCanWritePastoralContent(ctxWith(['pastoral_content:read'])),
    );
  });

  it('allows write with pastoral_content:upload', () => {
    assert.doesNotThrow(() =>
      assertCanWritePastoralContent(ctxWith(['pastoral_content:upload'])),
    );
  });

  it('allows moderate with pastoral_content:moderate or publish', () => {
    assert.doesNotThrow(() =>
      assertCanModeratePastoralContent(ctxWith(['pastoral_content:moderate'])),
    );
    assert.doesNotThrow(() =>
      assertCanModeratePastoralContent(ctxWith(['pastoral_content:publish'])),
    );
    assert.throws(() =>
      assertCanModeratePastoralContent(ctxWith(['pastoral_content:read'])),
    );
  });

  it('allows analytics with pastoral_analytics:read', () => {
    assert.doesNotThrow(() =>
      assertCanReadPastoralAnalytics(ctxWith(['pastoral_analytics:read'])),
    );
    assert.throws(() =>
      assertCanReadPastoralAnalytics(ctxWith(['pastoral_content:write'])),
    );
  });

  it('allows schedule with schedule or publish; live edit needs publish', () => {
    assert.doesNotThrow(() =>
      assertCanSchedulePastoralContent(ctxWith(['pastoral_content:schedule'])),
    );
    assert.doesNotThrow(() =>
      assertCanSchedulePastoralContent(ctxWith(['pastoral_content:publish'])),
    );
    assert.throws(() =>
      assertCanSchedulePastoralContent(ctxWith(['pastoral_content:write'])),
    );
    assert.doesNotThrow(() =>
      assertCanPublishPastoralContent(ctxWith(['pastoral_content:publish'])),
    );
    assert.throws(() =>
      assertCanPublishPastoralContent(ctxWith(['pastoral_content:schedule'])),
    );
  });
});
