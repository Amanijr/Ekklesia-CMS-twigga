import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { listAccountActivityQuerySchema } from '../accounts-schemas.ts';
import {
  auditRowToActivityEvent,
  compareActivityEvents,
  decodeActivityCursor,
  encodeActivityCursor,
  paginateActivityEvents,
  type AccountActivityEvent,
} from '../account-activity-timeline-core.ts';
import { sanitizeAuditMetadata } from '@/platform/audit/sanitize.ts';
import { hasPlatformPermission } from '@/platform/auth';
import { AppError } from '@/platform/errors/app-error.ts';
import {
  assertPlatformAccountsRead,
  assertPlatformAuditRead,
} from '../policies.ts';
import type { PlatformCtx } from '@/platform/auth';

const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const OPERATOR = '22222222-2222-4222-8222-222222222222';

function platformCtx(perms: string[]): PlatformCtx {
  return {
    actor: { userAccountId: OPERATOR },
    requestId: 'req-1',
    locale: 'en',
    platformPermissions: new Set(perms),
    isPlatformOperator: true,
  };
}

function sampleEvent(
  partial: Partial<AccountActivityEvent> & { id: string; occurredAt: string },
): AccountActivityEvent {
  return {
    category: 'authentication',
    description: 'Test event',
    actor: { kind: 'user', userAccountId: ACCOUNT, label: 'Account holder' },
    outcome: 'success',
    source: 'platform_audit',
    scope: 'platform',
    churchId: null,
    churchName: null,
    referenceId: null,
    requestId: null,
    metadata: {},
    ...partial,
  };
}

describe('account activity timeline core', () => {
  it('sorts newest first', () => {
    const events = [
      sampleEvent({ id: 'a', occurredAt: '2025-01-01T00:00:00.000Z' }),
      sampleEvent({ id: 'b', occurredAt: '2025-06-01T00:00:00.000Z' }),
    ];
    const sorted = [...events].sort(compareActivityEvents);
    assert.equal(sorted[0]?.id, 'b');
  });

  it('filters by category and paginates with cursor', () => {
    const events = [
      sampleEvent({
        id: 'auth-1',
        occurredAt: '2025-06-03T00:00:00.000Z',
        category: 'authentication',
      }),
      sampleEvent({
        id: 'mfa-1',
        occurredAt: '2025-06-02T00:00:00.000Z',
        category: 'mfa',
      }),
      sampleEvent({
        id: 'auth-2',
        occurredAt: '2025-06-01T00:00:00.000Z',
        category: 'authentication',
      }),
    ];
    const page1 = paginateActivityEvents(events, {
      category: 'authentication',
      limit: 1,
      cursor: null,
    });
    assert.equal(page1.items.length, 1);
    assert.equal(page1.items[0]?.id, 'auth-1');
    assert.ok(page1.nextCursor);

    const page2 = paginateActivityEvents(events, {
      category: 'authentication',
      limit: 1,
      cursor: decodeActivityCursor(page1.nextCursor),
    });
    assert.equal(page2.items[0]?.id, 'auth-2');
    assert.equal(page2.nextCursor, null);
  });

  it('maps platform MFA audits to platform_admin category', () => {
    const event = auditRowToActivityEvent({
      id: 'ev-1',
      action: 'platform.account.mfa.resend',
      outcome: 'success',
      createdAt: '2025-01-01T00:00:00.000Z',
      actorUserId: OPERATOR,
      churchId: null,
      churchName: null,
      entityId: ACCOUNT,
      requestId: 'req-9',
      metadata: { otp: '123456', sessionId: 'sess' },
      scope: 'platform',
      subjectAccountId: ACCOUNT,
      operatorAccountIds: new Set([OPERATOR]),
    });
    assert.equal(event.category, 'platform_admin');
    assert.equal(event.actor.kind, 'platform_operator');
    assert.equal(event.metadata.otp, '[redacted]');
  });

  it('round-trips activity cursors', () => {
    const raw = encodeActivityCursor({
      occurredAt: '2025-01-01T00:00:00.000Z',
      id: 'platform-audit:abc',
    });
    const decoded = decodeActivityCursor(raw);
    assert.deepEqual(decoded, {
      occurredAt: '2025-01-01T00:00:00.000Z',
      id: 'platform-audit:abc',
    });
  });

  it('redacts sensitive audit metadata keys', () => {
    const meta = sanitizeAuditMetadata({
      token: 'secret',
      revoked: 2,
      nested: { pin: '1234' },
    });
    assert.equal(meta.token, '[redacted]');
    assert.equal((meta.nested as Record<string, unknown>).pin, '[redacted]');
  });
});

describe('account activity access', () => {
  it('parses list query schema', () => {
    const q = listAccountActivityQuerySchema.parse({
      category: 'mfa',
      limit: '10',
    });
    assert.equal(q.category, 'mfa');
    assert.equal(q.limit, 10);
  });

  it('requires accounts_read for directory activity', () => {
    assert.throws(
      () => assertPlatformAccountsRead(platformCtx([])),
      (err: unknown) => err instanceof AppError && err.status === 403,
    );
    assert.doesNotThrow(() =>
      assertPlatformAccountsRead(platformCtx(['platform:accounts_read'])),
    );
  });

  it('tenant audit requires audit_read permission', () => {
    assert.equal(
      hasPlatformPermission(platformCtx(['platform:accounts_read']), 'platform:audit_read'),
      false,
    );
    assert.doesNotThrow(() =>
      assertPlatformAuditRead(platformCtx(['platform:audit_read'])),
    );
  });
});