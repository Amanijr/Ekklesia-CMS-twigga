import type { PlatformCtx } from '@/platform/auth';
import { hasPlatformPermission } from '@/platform/auth';
import { churchCollection } from '@/platform/db/tenant-docs';
import { notFound, validationFailed } from '@/platform/errors';
import {
  listChurchIds,
  listPlatformDocs,
} from '@/platform/twigga/platform-docs';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
} from '@/platform/twigga/document';
import { getChurchByIdTwigga } from '@/modules/churches/repository-twigga';
import { assertPlatformAccountsRead } from './policies';
import {
  auditRowToActivityEvent,
  decodeActivityCursor,
  paginateActivityEvents,
  type AccountActivityCategory,
  type AccountActivityEvent,
} from './account-activity-timeline-core';
import type { ListAccountActivityQuery } from './accounts-schemas';

const ACCOUNTS = 'identity/user_accounts';
const OPERATORS = 'platform/operators';
const MFA_CHALLENGES = 'identity/mfa_challenges';
const SESSIONS = 'identity/sessions';

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function canReadTenantAudit(ctx: PlatformCtx): boolean {
  return (
    hasPlatformPermission(ctx, 'platform:audit_read') ||
    hasPlatformPermission(ctx, 'platform:security_read') ||
    hasPlatformPermission(ctx, 'platform:admin')
  );
}

async function operatorAccountIds(): Promise<Set<string>> {
  const rows = await listPlatformDocs(OPERATORS, 200);
  return new Set(
    rows
      .filter((row) => !row.fields.deletedAt)
      .map((row) => String(row.fields.userAccountId ?? ''))
      .filter(Boolean),
  );
}

async function membershipChurches(
  userAccountId: string,
): Promise<
  Array<{ churchId: string; churchName: string; personId: string | null }>
> {
  const out: Array<{
    churchId: string;
    churchName: string;
    personId: string | null;
  }> = [];
  for (const churchId of await listChurchIds()) {
    const church = await getChurchByIdTwigga(churchId);
    const orgs = await twiggaQueryDocuments(
      churchCollection(churchId, 'organisation_users'),
      { limit: 500 },
    );
    for (const org of orgs) {
      if (org.fields.deletedAt) continue;
      if (String(org.fields.userAccountId ?? '') !== userAccountId) continue;
      out.push({
        churchId,
        churchName: church?.name ?? churchId,
        personId: asString(org.fields.personId),
      });
    }
  }
  return out;
}

function platformAuditMatchesAccount(
  fields: Record<string, unknown>,
  userAccountId: string,
): boolean {
  if (String(fields.entityId ?? '') === userAccountId) return true;
  if (String(fields.actorUserId ?? '') === userAccountId) return true;
  return false;
}

async function collectPlatformAuditEvents(
  userAccountId: string,
  operatorIds: Set<string>,
  churchNames: Map<string, string>,
): Promise<AccountActivityEvent[]> {
  const rows = await listPlatformDocs('platform/audit_events', 500);
  const events: AccountActivityEvent[] = [];
  for (const row of rows) {
    const fields = row.fields;
    if (!platformAuditMatchesAccount(fields, userAccountId)) continue;
    const churchId = asString(fields.churchId);
    events.push(
      auditRowToActivityEvent({
        id: String(fields.id ?? row.id),
        action: String(fields.action ?? ''),
        outcome: String(fields.outcome ?? 'success'),
        createdAt: String(fields.createdAt ?? ''),
        actorUserId: asString(fields.actorUserId),
        churchId,
        churchName: churchId ? (churchNames.get(churchId) ?? null) : null,
        entityId: asString(fields.entityId),
        requestId: asString(fields.requestId),
        metadata:
          fields.metadata && typeof fields.metadata === 'object'
            ? (fields.metadata as Record<string, unknown>)
            : {},
        scope: 'platform',
        subjectAccountId: userAccountId,
        operatorAccountIds: operatorIds,
      }),
    );
  }
  return events;
}

async function listTenantAuditFields() {
  const out: Array<Record<string, unknown>> = [];
  for (const churchId of await listChurchIds()) {
    const rows = await twiggaQueryDocuments(
      churchCollection(churchId, 'audit_events'),
      { limit: 500 },
    );
    for (const row of rows) {
      out.push({
        ...row.fields,
        id: String(row.fields.id ?? row.id),
        churchId,
      });
    }
  }
  return out;
}

async function collectTenantAuditEvents(
  userAccountId: string,
  allowedChurchIds: Set<string>,
  operatorIds: Set<string>,
  churchNames: Map<string, string>,
): Promise<AccountActivityEvent[]> {
  const rows = await listTenantAuditFields();
  const events: AccountActivityEvent[] = [];
  for (const fields of rows) {
    const churchId = String(fields.churchId ?? '');
    if (!allowedChurchIds.has(churchId)) continue;
    if (String(fields.actorUserId ?? '') !== userAccountId) continue;
    if (String(fields.entityId ?? '') === userAccountId) {
      // included via actor
    }
    events.push(
      auditRowToActivityEvent({
        id: String(fields.id),
        action: String(fields.action ?? ''),
        outcome: String(fields.outcome ?? 'success'),
        createdAt: String(fields.createdAt ?? ''),
        actorUserId: asString(fields.actorUserId),
        churchId,
        churchName: churchNames.get(churchId) ?? null,
        entityId: asString(fields.entityId),
        requestId: asString(fields.requestId),
        metadata:
          fields.metadata && typeof fields.metadata === 'object'
            ? (fields.metadata as Record<string, unknown>)
            : {},
        scope: 'tenant',
        subjectAccountId: userAccountId,
        operatorAccountIds: operatorIds,
      }),
    );
  }
  return events;
}

function accountRecordEvents(
  userAccountId: string,
  fields: Record<string, unknown>,
): AccountActivityEvent[] {
  const events: AccountActivityEvent[] = [];
  const createdAt = asString(fields.createdAt);
  if (createdAt) {
    events.push({
      id: `account:created:${userAccountId}`,
      occurredAt: createdAt,
      category: 'account_lifecycle',
      description: 'Account record created',
      actor: { kind: 'system', userAccountId: null, label: 'System' },
      outcome: 'success',
      source: 'account_record',
      scope: 'identity',
      churchId: null,
      churchName: null,
      referenceId: userAccountId,
      requestId: null,
      metadata: {},
    });
  }

  const lastLoginAt = asString(fields.lastLoginAt);
  if (lastLoginAt) {
    events.push({
      id: `account:last_login:${userAccountId}:${lastLoginAt}`,
      occurredAt: lastLoginAt,
      category: 'authentication',
      description: 'Last successful login (recorded on account)',
      actor: {
        kind: 'user',
        userAccountId,
        label: 'Account holder',
      },
      outcome: 'success',
      source: 'account_record',
      scope: 'identity',
      churchId: null,
      churchName: null,
      referenceId: userAccountId,
      requestId: null,
      metadata: {},
    });
  }

  const verifiedAt =
    asString(fields.emailVerifiedAt) ?? asString(fields.verifiedAt);
  if (verifiedAt && fields.emailVerified !== false) {
    events.push({
      id: `account:verified:${userAccountId}:${verifiedAt}`,
      occurredAt: verifiedAt,
      category: 'account_lifecycle',
      description: 'Account verified',
      actor: {
        kind: 'user',
        userAccountId,
        label: 'Account holder',
      },
      outcome: 'success',
      source: 'account_record',
      scope: 'identity',
      churchId: null,
      churchName: null,
      referenceId: asString(fields.verifiedBy),
      requestId: null,
      metadata: {},
    });
  }

  const deletedAt = asString(fields.deletedAt);
  if (deletedAt) {
    events.push({
      id: `account:deleted:${userAccountId}:${deletedAt}`,
      occurredAt: deletedAt,
      category: 'account_lifecycle',
      description: 'Account marked deleted',
      actor: { kind: 'system', userAccountId: null, label: 'System' },
      outcome: 'success',
      source: 'account_record',
      scope: 'identity',
      churchId: null,
      churchName: null,
      referenceId: userAccountId,
      requestId: null,
      metadata: {},
    });
  }

  return events;
}

async function recoveryRecordEvents(
  userAccountId: string,
): Promise<AccountActivityEvent[]> {
  const rows = await twiggaQueryDocuments('identity/pin_recovery', {
    limit: 200,
  });
  const events: AccountActivityEvent[] = [];
  const now = Date.now();
  for (const row of rows.filter(
    (r) => String(r.fields.userAccountId ?? '') === userAccountId,
  )) {
    const recoveryId = String(row.fields.id ?? row.id);
    const createdAt = asString(row.fields.createdAt);
    if (createdAt) {
      events.push({
        id: `recovery:initiated:${recoveryId}`,
        occurredAt: createdAt,
        category: 'recovery',
        description: 'PIN recovery requested',
        actor: {
          kind: 'user',
          userAccountId,
          label: 'Account holder',
        },
        outcome: 'success',
        source: 'identity_recovery',
        scope: 'identity',
        churchId: null,
        churchName: null,
        referenceId: recoveryId.slice(0, 8),
        requestId: null,
        metadata: {},
      });
    }
    const usedAt = asString(row.fields.usedAt);
    if (usedAt) {
      events.push({
        id: `recovery:completed:${recoveryId}`,
        occurredAt: usedAt,
        category: 'recovery',
        description: 'PIN recovery completed',
        actor: {
          kind: 'user',
          userAccountId,
          label: 'Account holder',
        },
        outcome: 'success',
        source: 'identity_recovery',
        scope: 'identity',
        churchId: null,
        churchName: null,
        referenceId: recoveryId.slice(0, 8),
        requestId: null,
        metadata: {},
      });
    } else {
      const expiresAt = String(row.fields.expiresAt ?? '');
      const expired =
        expiresAt && new Date(expiresAt).getTime() <= now && !row.fields.usedAt;
      if (expired && expiresAt) {
        events.push({
          id: `recovery:expired:${recoveryId}`,
          occurredAt: expiresAt,
          category: 'recovery',
          description: 'PIN recovery link expired unused',
          actor: { kind: 'system', userAccountId: null, label: 'System' },
          outcome: 'expired',
          source: 'identity_recovery',
          scope: 'identity',
          churchId: null,
          churchName: null,
          referenceId: recoveryId.slice(0, 8),
          requestId: null,
          metadata: {},
        });
      }
    }
  }
  return events;
}

async function mfaChallengeEvents(
  userAccountId: string,
): Promise<AccountActivityEvent[]> {
  const rows = await twiggaQueryDocuments(MFA_CHALLENGES, { limit: 200 });
  const now = Date.now();
  const events: AccountActivityEvent[] = [];
  for (const row of rows.filter(
    (r) => String(r.fields.userAccountId ?? '') === userAccountId,
  )) {
    const sessionId = String(row.id);
    const lastSentAtMs =
      typeof row.fields.lastSentAtMs === 'number' ? row.fields.lastSentAtMs : null;
    if (lastSentAtMs) {
      events.push({
        id: `mfa:otp_sent:${sessionId}:${lastSentAtMs}`,
        occurredAt: new Date(lastSentAtMs).toISOString(),
        category: 'mfa',
        description: 'MFA OTP issued',
        actor: { kind: 'system', userAccountId: null, label: 'System' },
        outcome:
          typeof row.fields.sendlyVerificationId === 'string'
            ? 'success'
            : 'unknown',
        source: 'identity_mfa',
        scope: 'identity',
        churchId: null,
        churchName: null,
        referenceId: sessionId.slice(0, 8),
        requestId: asString(row.fields.sendlyVerificationId),
        metadata: {
          deliveryTracked:
            typeof row.fields.sendlyVerificationId === 'string',
        },
      });
    }
    const expiresAtMs =
      typeof row.fields.expiresAtMs === 'number' ? row.fields.expiresAtMs : null;
    if (expiresAtMs && expiresAtMs <= now) {
      events.push({
        id: `mfa:challenge_expired:${sessionId}:${expiresAtMs}`,
        occurredAt: new Date(expiresAtMs).toISOString(),
        category: 'mfa',
        description: 'MFA challenge expired',
        actor: { kind: 'system', userAccountId: null, label: 'System' },
        outcome: 'expired',
        source: 'identity_mfa',
        scope: 'identity',
        churchId: null,
        churchName: null,
        referenceId: sessionId.slice(0, 8),
        requestId: null,
        metadata: {},
      });
    }
  }
  return events;
}

async function sessionRecordEvents(
  userAccountId: string,
): Promise<AccountActivityEvent[]> {
  const rows = (
    await twiggaQueryDocuments(SESSIONS, { limit: 500 })
  ).filter((r) => String(r.fields.userAccountId ?? '') === userAccountId);
  const events: AccountActivityEvent[] = [];
  const now = Date.now();
  for (const row of rows) {
    const sessionId = String(row.fields.id ?? row.id);
    const createdAt = asString(row.fields.createdAt);
    const expiresAtMs = Number(row.fields.expiresAtMs ?? 0);
    if (createdAt) {
      events.push({
        id: `session:created:${sessionId}`,
        occurredAt: createdAt,
        category: 'session',
        description: 'Session created',
        actor: {
          kind: 'user',
          userAccountId,
          label: 'Account holder',
        },
        outcome: expiresAtMs > now ? 'success' : 'expired',
        source: 'identity_session',
        scope: 'identity',
        churchId: asString(row.fields.activeChurchId),
        churchName: null,
        referenceId: sessionId.slice(0, 8),
        requestId: null,
        metadata: {
          activeChurchId: asString(row.fields.activeChurchId),
        },
      });
    }
  }
  return events;
}

export type AccountActivityCoverage = {
  loginLogoutHistory: 'unavailable' | 'partial';
  loginLogoutNote: string;
  tenantActivity: 'included' | 'withheld_permission';
  scanLimits: {
    platformAuditCap: number;
    tenantAuditCapPerChurch: number;
    identityCollectionCap: number;
  };
};

export async function listDirectoryAccountActivity(
  ctx: PlatformCtx,
  userAccountId: string,
  query: ListAccountActivityQuery,
): Promise<{
  accountId: string;
  categories: AccountActivityCategory[];
  churches: Array<{ id: string; name: string }>;
  coverage: AccountActivityCoverage;
  items: AccountActivityEvent[];
  nextCursor: string | null;
}> {
  assertPlatformAccountsRead(ctx);
  const fields = await twiggaGetDocument(ACCOUNTS, userAccountId);
  if (!fields) throw notFound();

  const memberships = await membershipChurches(userAccountId);
  const allowedChurchIds = new Set(memberships.map((m) => m.churchId));
  const churchNames = new Map(
    memberships.map((m) => [m.churchId, m.churchName]),
  );

  if (query.churchId && !allowedChurchIds.has(query.churchId)) {
    throw validationFailed([
      {
        field: 'churchId',
        code: 'invalid',
        message: 'Church is not linked to this account.',
      },
    ]);
  }

  const tenantIncluded = canReadTenantAudit(ctx);
  const operatorIds = await operatorAccountIds();

  const [
    platformAudit,
    tenantAudit,
    accountRecords,
    recovery,
    mfa,
    sessions,
  ] = await Promise.all([
    collectPlatformAuditEvents(userAccountId, operatorIds, churchNames),
    tenantIncluded
      ? collectTenantAuditEvents(
          userAccountId,
          allowedChurchIds,
          operatorIds,
          churchNames,
        )
      : Promise.resolve([]),
    Promise.resolve(accountRecordEvents(userAccountId, fields)),
    recoveryRecordEvents(userAccountId),
    mfaChallengeEvents(userAccountId),
    sessionRecordEvents(userAccountId),
  ]);

  const merged = [
    ...platformAudit,
    ...tenantAudit,
    ...accountRecords,
    ...recovery,
    ...mfa,
    ...sessions,
  ].filter((e) => e.occurredAt);

  const cursor = decodeActivityCursor(query.cursor);
  const { items, nextCursor } = paginateActivityEvents(merged, {
    category: query.category,
    from: query.from,
    to: query.to,
    churchId: query.churchId,
    limit: query.limit,
    cursor,
  });

  return {
    accountId: userAccountId,
    categories: [
      'account_lifecycle',
      'authentication',
      'mfa',
      'session',
      'recovery',
      'platform_admin',
      'tenant',
    ],
    churches: memberships.map((m) => ({ id: m.churchId, name: m.churchName })),
    coverage: {
      loginLogoutHistory: 'unavailable',
      loginLogoutNote:
        'Per-event login and logout audit records are not stored in the current identity flow. Last login on the account record and session records are shown where available.',
      tenantActivity: tenantIncluded ? 'included' : 'withheld_permission',
      scanLimits: {
        platformAuditCap: 500,
        tenantAuditCapPerChurch: 500,
        identityCollectionCap: 500,
      },
    },
    items,
    nextCursor,
  };
}