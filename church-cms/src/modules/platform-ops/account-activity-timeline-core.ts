import { sanitizeAuditMetadata } from '@/platform/audit/sanitize';

export const ACCOUNT_ACTIVITY_CATEGORIES = [
  'account_lifecycle',
  'authentication',
  'mfa',
  'session',
  'recovery',
  'platform_admin',
  'tenant',
] as const;

export type AccountActivityCategory =
  (typeof ACCOUNT_ACTIVITY_CATEGORIES)[number];

export type AccountActivityActorKind =
  | 'user'
  | 'platform_operator'
  | 'system';

export type AccountActivitySource =
  | 'platform_audit'
  | 'tenant_audit'
  | 'identity_recovery'
  | 'identity_mfa'
  | 'identity_session'
  | 'account_record';

export type AccountActivityOutcome =
  | 'success'
  | 'failure'
  | 'denied'
  | 'pending'
  | 'expired'
  | 'unknown';

export type AccountActivityEvent = {
  id: string;
  occurredAt: string;
  category: AccountActivityCategory;
  description: string;
  actor: {
    kind: AccountActivityActorKind;
    userAccountId: string | null;
    label: string;
  };
  outcome: AccountActivityOutcome;
  source: AccountActivitySource;
  scope: 'platform' | 'tenant' | 'identity';
  churchId: string | null;
  churchName: string | null;
  referenceId: string | null;
  requestId: string | null;
  metadata: Record<string, unknown>;
};

export type AccountActivityCursor = {
  occurredAt: string;
  id: string;
};

export function encodeActivityCursor(cursor: AccountActivityCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

export function decodeActivityCursor(
  raw: string | undefined | null,
): AccountActivityCursor | null {
  if (!raw?.trim()) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as AccountActivityCursor;
    if (
      typeof parsed.occurredAt === 'string' &&
      typeof parsed.id === 'string'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function compareActivityEvents(
  a: AccountActivityEvent,
  b: AccountActivityEvent,
): number {
  const byTime = b.occurredAt.localeCompare(a.occurredAt);
  if (byTime !== 0) return byTime;
  return b.id.localeCompare(a.id);
}

export function categoryForAuditAction(
  action: string,
  scope: 'platform' | 'tenant',
): AccountActivityCategory {
  if (action.startsWith('platform.account.')) return 'platform_admin';
  if (action.startsWith('platform.')) return 'platform_admin';
  if (action.startsWith('auth.session.')) return 'session';
  if (action.startsWith('auth.')) return 'authentication';
  return scope === 'tenant' ? 'tenant' : 'platform_admin';
}

export function describeAuditAction(action: string): string {
  const labels: Record<string, string> = {
    'platform.account.status': 'Platform changed account status',
    'platform.account.sessions.revoke': 'Platform revoked account sessions',
    'platform.account.recovery.initiate': 'Platform initiated PIN recovery',
    'platform.account.verify.manual': 'Platform verified account manually',
    'platform.account.soft_delete': 'Platform soft-deleted account',
    'platform.account.mfa.resend': 'Platform resent MFA OTP',
    'platform.account.mfa.invalidate': 'Platform invalidated MFA session',
    'auth.pin.changed': 'PIN changed',
    'auth.active_church.changed': 'Active church changed',
    'auth.session.revoked': 'Session revoked',
    'auth.session.revoked_others': 'Other sessions revoked',
  };
  return labels[action] ?? action.replaceAll('.', ' ');
}

function normalizeOutcome(raw: string | null | undefined): AccountActivityOutcome {
  if (raw === 'success' || raw === 'failure' || raw === 'denied') return raw;
  if (raw === 'pending' || raw === 'expired') return raw;
  return 'unknown';
}

export function auditRowToActivityEvent(input: {
  id: string;
  action: string;
  outcome: string;
  createdAt: string;
  actorUserId: string | null;
  churchId: string | null;
  churchName: string | null;
  entityId: string | null;
  requestId: string | null;
  metadata: Record<string, unknown>;
  scope: 'platform' | 'tenant';
  subjectAccountId: string;
  operatorAccountIds: Set<string>;
}): AccountActivityEvent {
  const actorId = input.actorUserId;
  let actorKind: AccountActivityActorKind = 'system';
  let actorLabel = 'System';
  if (actorId) {
    if (input.operatorAccountIds.has(actorId)) {
      actorKind = 'platform_operator';
      actorLabel = 'Platform operator';
    } else if (actorId === input.subjectAccountId) {
      actorKind = 'user';
      actorLabel = 'Account holder';
    } else {
      actorKind = 'user';
      actorLabel = 'User';
    }
  }

  return {
    id: `${input.scope}-audit:${input.id}`,
    occurredAt: input.createdAt,
    category: categoryForAuditAction(input.action, input.scope),
    description: describeAuditAction(input.action),
    actor: {
      kind: actorKind,
      userAccountId: actorId,
      label: actorLabel,
    },
    outcome: normalizeOutcome(input.outcome),
    source: input.scope === 'tenant' ? 'tenant_audit' : 'platform_audit',
    scope: input.scope,
    churchId: input.churchId,
    churchName: input.churchName,
    referenceId: input.entityId,
    requestId: input.requestId,
    metadata: sanitizeAuditMetadata(input.metadata),
  };
}

export function paginateActivityEvents(
  events: AccountActivityEvent[],
  input: {
    category?: AccountActivityCategory;
    from?: string;
    to?: string;
    churchId?: string;
    limit: number;
    cursor: AccountActivityCursor | null;
  },
): { items: AccountActivityEvent[]; nextCursor: string | null } {
  let rows = [...events];

  if (input.category) {
    rows = rows.filter((r) => r.category === input.category);
  }
  if (input.from) {
    rows = rows.filter((r) => r.occurredAt >= input.from!);
  }
  if (input.to) {
    rows = rows.filter((r) => r.occurredAt <= input.to!);
  }
  if (input.churchId) {
    rows = rows.filter((r) => r.churchId === input.churchId);
  }

  rows.sort(compareActivityEvents);

  if (input.cursor) {
    rows = rows.filter((r) => {
      if (r.occurredAt < input.cursor!.occurredAt) return true;
      if (r.occurredAt > input.cursor!.occurredAt) return false;
      return r.id < input.cursor!.id;
    });
  }

  const hasMore = rows.length > input.limit;
  const items = rows.slice(0, input.limit);
  const tail = items[items.length - 1];
  const nextCursor =
    hasMore && tail
      ? encodeActivityCursor({ occurredAt: tail.occurredAt, id: tail.id })
      : null;

  return { items, nextCursor };
}