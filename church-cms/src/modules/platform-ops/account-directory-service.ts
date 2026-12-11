import { createHash, randomBytes } from 'node:crypto';

import type { PlatformCtx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { churchCollection } from '@/platform/db/tenant-docs';
import { writePlatformAudit } from '@/platform/audit';
import { sanitizeAuditMetadata } from '@/platform/audit/sanitize';
import { conflict, notFound, validationFailed } from '@/platform/errors';
import { getChurchByIdTwigga } from '@/modules/churches/repository-twigga';
import { insertPinRecoveryTokenTwigga } from '@/platform/auth/pin-recovery-twigga';
import { isUsableUserAccountStatus } from '@/platform/auth/account-status';
import {
  listChurchIds,
  listPlatformDocs,
} from '@/platform/twigga/platform-docs';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { getNotifyAdapter } from '@/platform/notify';
import { fillOutbound, outboundMessages } from '@/i18n/outbound-messages';
import {
  assertPlatformAccountsRead,
  assertPlatformAccountsWrite,
} from './policies';
import * as accountsRepo from './accounts-repository';
import type {
  AccountReasonBody,
  DeleteDirectoryAccountBody,
  ListDirectoryAccountsQuery,
  PatchDirectoryAccountBody,
  VerifyDirectoryAccountBody,
} from './accounts-schemas';

const ACCOUNTS = 'identity/user_accounts';
const OPERATORS = 'platform/operators';

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function displayNameFor(fields: Record<string, unknown>): string {
  return (
    asString(fields.displayName) ??
    asString(fields.email)?.split('@')[0] ??
    asString(fields.phoneE164) ??
    'Account'
  );
}

type Membership = {
  churchId: string;
  churchName: string;
  orgStatus: string;
  personId: string | null;
};

async function membershipIndex(): Promise<Map<string, Membership[]>> {
  const map = new Map<string, Membership[]>();
  const churchIds = await listChurchIds();
  for (const churchId of churchIds) {
    const church = await getChurchByIdTwigga(churchId);
    const orgs = await twiggaQueryDocuments(
      churchCollection(churchId, 'organisation_users'),
      { limit: 500 },
    );
    for (const org of orgs) {
      if (org.fields.deletedAt) continue;
      if (String(org.fields.churchId ?? churchId) !== churchId) continue;
      const userAccountId = String(org.fields.userAccountId ?? '');
      if (!userAccountId) continue;
      const list = map.get(userAccountId) ?? [];
      list.push({
        churchId,
        churchName: church?.name ?? churchId,
        orgStatus: String(org.fields.status ?? 'active'),
        personId: asString(org.fields.personId),
      });
      map.set(userAccountId, list);
    }
  }
  return map;
}

async function operatorIds(): Promise<Set<string>> {
  const rows = await listPlatformDocs(OPERATORS, 200);
  return new Set(
    rows
      .filter((row) => !row.fields.deletedAt)
      .map((row) => String(row.fields.userAccountId ?? '')),
  );
}

function accountType(
  userAccountId: string,
  memberships: Membership[],
  operators: Set<string>,
): string {
  if (operators.has(userAccountId)) return 'platform_administrator';
  if (memberships.length > 0) return 'church_account';
  return 'unassigned';
}

export async function listDirectoryAccounts(
  ctx: PlatformCtx,
  query: ListDirectoryAccountsQuery,
) {
  assertPlatformAccountsRead(ctx);
  const [rows, memberships, operators] = await Promise.all([
    twiggaQueryDocuments(ACCOUNTS, { limit: 500 }),
    membershipIndex(),
    operatorIds(),
  ]);

  const needle = query.q?.trim().toLowerCase() ?? '';
  const items = rows
    .filter((row) => (query.includeDeleted ? true : !row.fields.deletedAt))
    .map((row) => {
      const id = String(row.fields.id ?? row.id);
      const linked = memberships.get(id) ?? [];
      return {
        id,
        displayName: displayNameFor(row.fields),
        email: asString(row.fields.email),
        phoneE164: asString(row.fields.phoneE164),
        status: String(row.fields.status ?? 'active'),
        emailVerified: row.fields.emailVerified !== false,
        createdAt: asString(row.fields.createdAt),
        updatedAt: asString(row.fields.updatedAt),
        deletedAt: asString(row.fields.deletedAt),
        accountType: accountType(id, linked, operators),
        organizations: linked.map((item) => ({
          churchId: item.churchId,
          name: item.churchName,
          status: item.orgStatus,
        })),
      };
    })
    .filter((item) => {
      if (query.status && item.status !== query.status) return false;
      if (
        query.churchId &&
        !item.organizations.some((org) => org.churchId === query.churchId)
      ) {
        return false;
      }
      if (!needle) return true;
      const hay =
        `${item.displayName} ${item.email ?? ''} ${item.phoneE164 ?? ''} ${item.id}`.toLowerCase();
      return hay.includes(needle);
    })
    .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))
    .slice(0, query.limit);

  await writePlatformAudit(getDb(), ctx, {
    action: 'platform.accounts.directory.list',
    entityType: 'user_account',
    metadata: { count: items.length },
  });

  return { items, total: items.length };
}

async function loadAccount(userAccountId: string) {
  const fields = await twiggaGetDocument(ACCOUNTS, userAccountId);
  if (!fields) throw notFound();
  return fields;
}

async function recoveryHistory(userAccountId: string) {
  const rows = await twiggaQueryDocuments('identity/pin_recovery', { limit: 200 });
  return rows
    .filter((row) => String(row.fields.userAccountId ?? '') === userAccountId)
    .map((row) => ({
      id: String(row.fields.id ?? row.id).slice(0, 8),
      createdAt: asString(row.fields.createdAt),
      expiresAt: asString(row.fields.expiresAt),
      usedAt: asString(row.fields.usedAt),
      expired:
        !row.fields.usedAt &&
        new Date(String(row.fields.expiresAt ?? 0)).getTime() <= Date.now(),
    }))
    .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));
}

async function challengeHistory(userAccountId: string) {
  const rows = await twiggaQueryDocuments('identity/mfa_challenges', {
    limit: 200,
  });
  return rows
    .filter((row) => String(row.fields.userAccountId ?? '') === userAccountId)
    .map((row) => ({
      sessionRef: String(row.id).slice(0, 8),
      expiresAt:
        typeof row.fields.expiresAtMs === 'number'
          ? new Date(row.fields.expiresAtMs).toISOString()
          : null,
      expired:
        typeof row.fields.expiresAtMs === 'number'
          ? row.fields.expiresAtMs <= Date.now()
          : null,
      deliveryTracked: typeof row.fields.sendlyVerificationId === 'string',
    }));
}

async function auditForAccount(userAccountId: string) {
  const rows = await listPlatformDocs('platform/audit_events', 500);
  return rows
    .filter(
      (row) =>
        String(row.fields.entityId ?? '') === userAccountId ||
        String(row.fields.actorUserId ?? '') === userAccountId,
    )
    .sort((a, b) =>
      String(b.fields.createdAt ?? '').localeCompare(
        String(a.fields.createdAt ?? ''),
      ),
    )
    .slice(0, 40)
    .map((row) => ({
      id: String(row.fields.id ?? row.id),
      action: String(row.fields.action ?? ''),
      entityType: String(row.fields.entityType ?? ''),
      outcome: String(row.fields.outcome ?? ''),
      createdAt: String(row.fields.createdAt ?? ''),
      churchId: asString(row.fields.churchId),
    }));
}

export async function getDirectoryAccount(
  ctx: PlatformCtx,
  userAccountId: string,
) {
  assertPlatformAccountsRead(ctx);
  const fields = await loadAccount(userAccountId);
  const [memberships, operators, sessions, recovery, challenges, audit] =
    await Promise.all([
      membershipIndex(),
      operatorIds(),
      accountsRepo.listSessions(getDb(), { userAccountId, limit: 50 }),
      recoveryHistory(userAccountId),
      challengeHistory(userAccountId),
      auditForAccount(userAccountId),
    ]);
  const linked = memberships.get(userAccountId) ?? [];
  const security = await accountsRepo.getAuthUserSecurity(
    getDb(),
    userAccountId,
  );

  return {
    id: userAccountId,
    displayName: displayNameFor(fields),
    email: asString(fields.email),
    phoneE164: asString(fields.phoneE164),
    status: String(fields.status ?? 'active'),
    emailVerified: fields.emailVerified !== false,
    phoneVerified: fields.phoneVerified === true,
    createdAt: asString(fields.createdAt),
    updatedAt: asString(fields.updatedAt),
    deletedAt: asString(fields.deletedAt),
    lastLoginAt: asString(fields.lastLoginAt),
    accountType: accountType(userAccountId, linked, operators),
    mfaEnabled: Boolean(security?.twoFactorEnabled),
    organizations: linked,
    sessions: sessions.map((session: {
      id: string;
      createdAt: Date;
      expiresAt: Date;
      activeChurchId: string | null;
    }) => ({
      id: session.id,
      createdAt:
        session.createdAt instanceof Date
          ? session.createdAt.toISOString()
          : String(session.createdAt),
      expiresAt:
        session.expiresAt instanceof Date
          ? session.expiresAt.toISOString()
          : String(session.expiresAt),
      activeChurchId: session.activeChurchId,
    })),
    recovery,
    challenges,
    audit,
    verification: {
      method: fields.emailVerified === false ? 'pending' : 'email',
      verifiedAt: asString(fields.emailVerifiedAt) ?? asString(fields.verifiedAt),
      verifiedBy: asString(fields.verifiedBy),
      reason: asString(fields.verificationReason),
    },
  };
}

async function setAccountStatus(
  userAccountId: string,
  status: string,
  actorUserId: string,
  extra: Record<string, unknown> = {},
) {
  const current = await loadAccount(userAccountId);
  await twiggaSetDocument(ACCOUNTS, userAccountId, {
    ...current,
    ...extra,
    status,
    updatedBy: actorUserId,
    updatedAt: new Date().toISOString(),
  });
}

export async function patchDirectoryAccount(
  ctx: PlatformCtx,
  userAccountId: string,
  body: PatchDirectoryAccountBody,
) {
  assertPlatformAccountsWrite(ctx);
  if (userAccountId === ctx.actor.userAccountId) {
    throw validationFailed([
      {
        field: 'status',
        code: 'invalid',
        message: 'You cannot change the status of your own account.',
      },
    ]);
  }
  const current = await loadAccount(userAccountId);
  if (current.deletedAt) throw conflict('This account is already deleted.');

  await setAccountStatus(
    userAccountId,
    body.status,
    ctx.actor.userAccountId,
  );

  let revoked = 0;
  if (body.status !== 'active') {
    revoked = await accountsRepo.revokeSessionsForUser(getDb(), userAccountId);
  }

  await writePlatformAudit(getDb(), ctx, {
    action: 'platform.account.status',
    entityType: 'user_account',
    entityId: userAccountId,
    metadata: sanitizeAuditMetadata({
      from: String(current.status ?? 'active'),
      to: body.status,
      reason: body.reason,
      revoked,
    }),
  });

  return { id: userAccountId, status: body.status, revoked };
}

export async function revokeDirectoryAccountSessions(
  ctx: PlatformCtx,
  userAccountId: string,
  body: AccountReasonBody,
) {
  assertPlatformAccountsWrite(ctx);
  await loadAccount(userAccountId);
  const revoked = await accountsRepo.revokeSessionsForUser(
    getDb(),
    userAccountId,
  );
  await writePlatformAudit(getDb(), ctx, {
    action: 'platform.account.sessions.revoke',
    entityType: 'user_account',
    entityId: userAccountId,
    metadata: sanitizeAuditMetadata({ revoked, reason: body.reason }),
  });
  return { id: userAccountId, revoked };
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function initiateDirectoryAccountRecovery(
  ctx: PlatformCtx,
  userAccountId: string,
  body: AccountReasonBody,
) {
  assertPlatformAccountsWrite(ctx);
  const fields = await loadAccount(userAccountId);
  if (fields.deletedAt) throw conflict('This account is deleted.');
  const status = String(fields.status ?? 'active');
  if (!isUsableUserAccountStatus(status)) {
    throw conflict('Recovery can be started only for an active account.');
  }

  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  await insertPinRecoveryTokenTwigga({
    userAccountId,
    tokenHash,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });

  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.APP_ORIGIN?.trim() ||
    'http://localhost:3000';
  const resetUrl = `${origin}/reset-pin?token=${encodeURIComponent(token)}`;
  const copy = outboundMessages(null);
  const vars = { resetUrl, product: 'Ekklesia' };
  const channels: string[] = [];
  const phone = asString(fields.phoneE164);
  const email = asString(fields.email);

  if (phone) {
    try {
      await getNotifyAdapter().send({
        channel: 'sms',
        to: phone,
        body: fillOutbound(copy.pinRecoverySms, vars),
        idempotencyKey: `platform-pin-recovery:${tokenHash.slice(0, 24)}`,
      });
      channels.push('sms');
    } catch {
      channels.push('sms_failed');
    }
  }
  if (email && !email.endsWith('@phone.users.local')) {
    try {
      const { sendTransactionalEmail } = await import('@/platform/notify/mail');
      const sent = await sendTransactionalEmail({
        to: email,
        subject: fillOutbound(copy.pinRecoveryEmailSubject, vars),
        text: fillOutbound(copy.pinRecoveryEmailText, vars),
      });
      channels.push(sent.ok ? 'email' : 'email_failed');
    } catch {
      channels.push('email_failed');
    }
  }

  await writePlatformAudit(getDb(), ctx, {
    action: 'platform.account.recovery.initiate',
    entityType: 'user_account',
    entityId: userAccountId,
    metadata: sanitizeAuditMetadata({
      reason: body.reason,
      channels,
    }),
  });

  return {
    id: userAccountId,
    initiated: true,
    channels,
    expiresInMinutes: 60,
  };
}

export async function verifyDirectoryAccountEmail(
  ctx: PlatformCtx,
  userAccountId: string,
  body: VerifyDirectoryAccountBody,
) {
  assertPlatformAccountsWrite(ctx);
  const current = await loadAccount(userAccountId);
  if (current.deletedAt) throw conflict('This account is deleted.');
  const previous = current.emailVerified !== false;
  await twiggaSetDocument(ACCOUNTS, userAccountId, {
    ...current,
    emailVerified: true,
    verifiedAt: new Date().toISOString(),
    verifiedBy: ctx.actor.userAccountId,
    verificationReason: body.reason,
    verificationEvidence: body.evidence,
    updatedBy: ctx.actor.userAccountId,
    updatedAt: new Date().toISOString(),
  });
  await writePlatformAudit(getDb(), ctx, {
    action: 'platform.account.verify.manual',
    entityType: 'user_account',
    entityId: userAccountId,
    metadata: sanitizeAuditMetadata({
      from: previous,
      to: true,
      reason: body.reason,
      evidenceRecorded: true,
    }),
  });
  return { id: userAccountId, emailVerified: true };
}

export async function softDeleteDirectoryAccount(
  ctx: PlatformCtx,
  userAccountId: string,
  body: DeleteDirectoryAccountBody,
) {
  assertPlatformAccountsWrite(ctx);
  if (userAccountId === ctx.actor.userAccountId) {
    throw validationFailed([
      {
        field: 'confirm',
        code: 'invalid',
        message: 'You cannot delete your own account.',
      },
    ]);
  }
  const current = await loadAccount(userAccountId);
  if (current.deletedAt) throw conflict('This account is already deleted.');
  if (String(current.status ?? '') !== 'pending_deletion') {
    throw conflict('Mark the account pending deletion before deleting it.');
  }

  const memberships = await membershipIndex();
  const linked = memberships.get(userAccountId) ?? [];

  await setAccountStatus(userAccountId, 'disabled', ctx.actor.userAccountId, {
    deletedAt: new Date().toISOString(),
    deletedBy: ctx.actor.userAccountId,
    deletionReason: body.reason,
  });
  const revoked = await accountsRepo.revokeSessionsForUser(
    getDb(),
    userAccountId,
  );

  await writePlatformAudit(getDb(), ctx, {
    action: 'platform.account.soft_delete',
    entityType: 'user_account',
    entityId: userAccountId,
    metadata: sanitizeAuditMetadata({
      reason: body.reason,
      revoked,
      retainedMemberships: linked.length,
    }),
  });

  return {
    id: userAccountId,
    deleted: true,
    revoked,
    retainedMemberships: linked.length,
  };
}