import { createHash } from 'node:crypto';
import {
  and,
  desc,
  eq,
  inArray,
  isNull,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { z } from 'zod';

import { fillOutbound, outboundMessages } from '@/i18n/outbound-messages';
import { can } from '@/modules/access-control/can';
import {
  permissions,
  rolePermissions,
  roles,
  userRoleAssignments,
} from '@/modules/access-control/db-schema';
import {
  approvalRequests,
  expenses,
  offerings,
} from '@/modules/finance/db-schema';
import { communicationPreferences } from '@/modules/messaging/db-schema';
import { delegations } from '@/modules/organisation/db-schema';
import {
  organisationUsers,
  people,
  personContacts,
  userAccounts,
} from '@/modules/people/db-schema';
import type { Ctx } from '@/platform/auth';
import {
  isAssignmentEffective,
  isDelegationGrantActive,
} from '@/platform/auth/effective-grants-logic';
import { getDb, type Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { getNotifyAdapter } from '@/platform/notify';
import { workflowNotifications } from './db-schema';

export const markWorkflowNotificationsReadSchema = z
  .object({
    id: z.guid().optional(),
    all: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Boolean(v.id) || v.all === true, {
    message: 'Provide id or all=true',
  });
export type MarkWorkflowNotificationsReadBody = z.infer<
  typeof markWorkflowNotificationsReadSchema
>;

export type WorkflowNotificationTone = 'info' | 'success' | 'warning' | 'danger';

export type ApprovalSubjectPermissionMap =
  | 'expense'
  | 'budget'
  | 'project'
  | 'announcement'
  | 'pastoral_content'
  | 'appointment_request';

export function approverPermissionsForSubject(
  subjectType: string,
): readonly string[] {
  switch (subjectType) {
    case 'expense':
      return ['disbursements:approve'];
    case 'budget':
      return ['budgets:approve'];
    case 'project':
      return ['projects:write', 'disbursements:approve'];
    case 'announcement':
      return ['announcements:publish'];
    case 'pastoral_content':
      return ['pastoral_content:approve', 'pastoral_content:publish'];
    case 'appointment_request':
      return ['appointments:write'];
    default:
      return ['disbursements:approve'];
  }
}

export function canActorDecideSubject(ctx: Ctx, subjectType: string): boolean {
  const codes = approverPermissionsForSubject(subjectType);
  return codes.some((code) => ctx.permissions.has(code));
}

/** Resolve church-scoped display names for user account IDs (never leaks cross-tenant PII). */
export async function resolveChurchUserNames(
  db: Db,
  churchId: string,
  userIds: readonly string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(userIds.filter(Boolean))];
  const map = new Map<string, string>();
  if (unique.length === 0) return map;

  const rows = await db
    .select({
      userAccountId: organisationUsers.userAccountId,
      displayName: people.displayName,
      fullName: people.fullName,
      email: userAccounts.email,
    })
    .from(organisationUsers)
    .leftJoin(people, eq(people.id, organisationUsers.personId))
    .leftJoin(userAccounts, eq(userAccounts.id, organisationUsers.userAccountId))
    .where(
      and(
        eq(organisationUsers.churchId, churchId),
        inArray(organisationUsers.userAccountId, unique),
        isNull(organisationUsers.deletedAt),
      ),
    );

  for (const r of rows) {
    const label =
      r.displayName?.trim() ||
      r.fullName?.trim() ||
      (r.email ? r.email.split('@')[0] : null);
    if (label) map.set(r.userAccountId, label);
  }
  return map;
}

/** Find active church users holding any of `permissionCodes`, excluding `excludeUserIds` (SoD). */
export async function findUsersWithAnyPermission(
  db: Db,
  churchId: string,
  permissionCodes: readonly string[],
  excludeUserIds: readonly string[] = [],
): Promise<string[]> {
  if (permissionCodes.length === 0) return [];
  const excluded = new Set(excludeUserIds);
  const now = new Date();
  const recipients = new Set<string>();

  const roleMatches = await db
    .select({
      userAccountId: userRoleAssignments.userAccountId,
      effectiveFrom: userRoleAssignments.effectiveFrom,
      effectiveTo: userRoleAssignments.effectiveTo,
    })
    .from(userRoleAssignments)
    .innerJoin(roles, eq(roles.id, userRoleAssignments.roleId))
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .innerJoin(permissions, eq(permissions.id, rolePermissions.permissionId))
    .innerJoin(
      organisationUsers,
      and(
        eq(organisationUsers.churchId, userRoleAssignments.churchId),
        eq(organisationUsers.userAccountId, userRoleAssignments.userAccountId),
      ),
    )
    .where(
      and(
        eq(userRoleAssignments.churchId, churchId),
        inArray(permissions.code, [...permissionCodes]),
        eq(organisationUsers.status, 'active'),
        isNull(userRoleAssignments.deletedAt),
        isNull(roles.deletedAt),
        isNull(organisationUsers.deletedAt),
      ),
    );

  for (const row of roleMatches) {
    if (excluded.has(row.userAccountId)) continue;
    if (isAssignmentEffective(row.effectiveFrom, row.effectiveTo, now)) {
      recipients.add(row.userAccountId);
    }
  }

  const delegationRows = await db
    .select({
      delegateUserId: delegations.delegateUserId,
      grants: delegations.grants,
      effectiveFrom: delegations.effectiveFrom,
      effectiveTo: delegations.effectiveTo,
      status: delegations.status,
    })
    .from(delegations)
    .where(
      and(
        eq(delegations.churchId, churchId),
        isNull(delegations.deletedAt),
        or(
          eq(delegations.status, 'active'),
          eq(delegations.status, 'scheduled'),
        ),
        lte(delegations.effectiveFrom, now),
      ),
    );

  const wanted = new Set(permissionCodes);
  for (const d of delegationRows) {
    if (excluded.has(d.delegateUserId)) continue;
    if (!isDelegationGrantActive(d.status, d.effectiveFrom, d.effectiveTo, now)) {
      continue;
    }
    const grants = Array.isArray(d.grants) ? d.grants : [];
    if (grants.some((g) => typeof g === 'string' && wanted.has(g))) {
      recipients.add(d.delegateUserId);
    }
  }

  return [...recipients];
}

async function sendBestEffortWorkflowSms(input: {
  ctx: Ctx;
  recipientUserId: string;
  smsType: 'review_needed' | 'decision';
  kindLabel: string;
  statusLabel?: string;
  dedupeSeed: string;
}): Promise<void> {
  try {
    const db = getDb();
    const [orgRow] = await db
      .select({
        personId: organisationUsers.personId,
        phoneE164: userAccounts.phoneE164,
        preferredLocale: people.preferredLocale,
      })
      .from(organisationUsers)
      .leftJoin(
        userAccounts,
        eq(userAccounts.id, organisationUsers.userAccountId),
      )
      .leftJoin(people, eq(people.id, organisationUsers.personId))
      .where(
        and(
          eq(organisationUsers.churchId, input.ctx.churchId),
          eq(organisationUsers.userAccountId, input.recipientUserId),
          eq(organisationUsers.status, 'active'),
          isNull(organisationUsers.deletedAt),
        ),
      )
      .limit(1);

    if (!orgRow) return;

    if (orgRow.personId) {
      const [pref] = await db
        .select({ smsOptIn: communicationPreferences.smsOptIn })
        .from(communicationPreferences)
        .where(
          and(
            eq(communicationPreferences.churchId, input.ctx.churchId),
            eq(communicationPreferences.personId, orgRow.personId),
            isNull(communicationPreferences.deletedAt),
          ),
        )
        .limit(1);
      if (pref?.smsOptIn === false) return;
    }

    let phone = orgRow.phoneE164?.trim() || null;
    if (!phone && orgRow.personId) {
      const [contact] = await db
        .select({ value: personContacts.value })
        .from(personContacts)
        .where(
          and(
            eq(personContacts.personId, orgRow.personId),
            eq(personContacts.channel, 'phone'),
            isNull(personContacts.deletedAt),
          ),
        )
        .orderBy(desc(personContacts.isPrimary))
        .limit(1);
      phone = contact?.value?.trim() || null;
    }
    if (!phone) return;

    const copy = outboundMessages(orgRow.preferredLocale ?? input.ctx.locale);
    const body =
      input.smsType === 'review_needed'
        ? fillOutbound(copy.workflowReviewNeededSms, { kind: input.kindLabel })
        : fillOutbound(copy.workflowDecisionSms, {
            kind: input.kindLabel,
            status: input.statusLabel ?? 'updated',
          });

    const idempotencyKey = createHash('sha256')
      .update(`wf:${input.recipientUserId}:${input.dedupeSeed}`)
      .digest('hex')
      .slice(0, 32);

    await getNotifyAdapter().send({
      channel: 'sms',
      to: phone,
      body,
      idempotencyKey,
    });
  } catch {
    // Best-effort — never interrupt workflow transitions.
  }
}

/**
 * Emit in-app workflow notifications (and optional privacy-safe SMS) to church staff.
 * Best-effort: never throws.
 */
export async function emitWorkflowNotifications(input: {
  ctx: Ctx;
  recipientUserIds: readonly string[];
  kind: string;
  tone: WorkflowNotificationTone;
  title: string;
  body: string;
  href: string;
  subjectType?: string;
  subjectId?: string;
  sms?: {
    type: 'review_needed' | 'decision';
    kindLabel: string;
    statusLabel?: string;
  };
}): Promise<void> {
  try {
    const uniqueRecipients = [...new Set(input.recipientUserIds)].filter(
      (id) => Boolean(id) && id !== input.ctx.actor.userAccountId,
    );
    if (uniqueRecipients.length === 0) return;

    const db = getDb();
    await db.insert(workflowNotifications).values(
      uniqueRecipients.map((recipientUserId) => ({
        id: newId(),
        churchId: input.ctx.churchId,
        recipientUserId,
        actorUserId: input.ctx.actor.userAccountId,
        kind: input.kind,
        tone: input.tone,
        title: input.title.slice(0, 200),
        body: input.body.slice(0, 500),
        href: input.href,
        subjectType: input.subjectType ?? null,
        subjectId: input.subjectId ?? null,
        createdBy: input.ctx.actor.userAccountId,
        updatedBy: input.ctx.actor.userAccountId,
      })),
    );

    if (input.sms) {
      const smsMeta = input.sms;
      const seed = `${input.kind}:${input.subjectId ?? ''}:${Date.now()}`;
      await Promise.allSettled(
        uniqueRecipients.map((recipientUserId) =>
          sendBestEffortWorkflowSms({
            ctx: input.ctx,
            recipientUserId,
            smsType: smsMeta.type,
            kindLabel: smsMeta.kindLabel,
            statusLabel: smsMeta.statusLabel,
            dedupeSeed: seed,
          }),
        ),
      );
    }
  } catch {
    // Best-effort — never fail business state changes.
  }
}

export async function listWorkflowNotifications(ctx: Ctx, limit = 25) {
  const db = getDb();
  const userId = ctx.actor.userAccountId;
  const bounded = Math.min(Math.max(limit, 1), 50);

  const [rows, [unreadRow]] = await Promise.all([
    db
      .select()
      .from(workflowNotifications)
      .where(
        and(
          eq(workflowNotifications.churchId, ctx.churchId),
          eq(workflowNotifications.recipientUserId, userId),
          isNull(workflowNotifications.deletedAt),
        ),
      )
      .orderBy(desc(workflowNotifications.createdAt))
      .limit(bounded),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(workflowNotifications)
      .where(
        and(
          eq(workflowNotifications.churchId, ctx.churchId),
          eq(workflowNotifications.recipientUserId, userId),
          isNull(workflowNotifications.readAt),
          isNull(workflowNotifications.deletedAt),
        ),
      ),
  ]);

  // Live actionable counts tailored to the signed-in user's permissions + SoD.
  const decidableTypes = [
    'expense',
    'budget',
    'project',
    'announcement',
    'pastoral_content',
    'appointment_request',
  ].filter((t) => canActorDecideSubject(ctx, t));

  let approvalsAwaitingMyDecision = 0;
  if (decidableTypes.length > 0) {
    const [r] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.churchId, ctx.churchId),
          eq(approvalRequests.status, 'pending'),
          inArray(approvalRequests.subjectType, decidableTypes),
          ne(approvalRequests.requestedByUserId, userId),
          isNull(approvalRequests.deletedAt),
        ),
      );
    approvalsAwaitingMyDecision = Number(r?.count ?? 0);
  }

  let offeringsAwaitingMyVerification = 0;
  if (can(ctx, 'offerings:verify')) {
    const [r] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(offerings)
      .where(
        and(
          eq(offerings.churchId, ctx.churchId),
          eq(offerings.status, 'recorded'),
          or(isNull(offerings.createdBy), ne(offerings.createdBy, userId)),
          isNull(offerings.deletedAt),
        ),
      );
    offeringsAwaitingMyVerification = Number(r?.count ?? 0);
  }

  const [[myReturnedApprovals], [myRejectedOfferings]] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.churchId, ctx.churchId),
          eq(approvalRequests.requestedByUserId, userId),
          inArray(approvalRequests.status, ['changes_requested', 'rejected']),
          isNull(approvalRequests.deletedAt),
        ),
      ),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(offerings)
      .where(
        and(
          eq(offerings.churchId, ctx.churchId),
          eq(offerings.createdBy, userId),
          eq(offerings.status, 'rejected'),
          isNull(offerings.deletedAt),
        ),
      ),
  ]);

  let readyToSettleCount = 0;
  if (can(ctx, 'disbursements:pay')) {
    const [r] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(expenses)
      .where(
        and(
          eq(expenses.churchId, ctx.churchId),
          eq(expenses.status, 'approved'),
          isNull(expenses.journalId),
          isNull(expenses.deletedAt),
        ),
      );
    readyToSettleCount += Number(r?.count ?? 0);
  }
  if (can(ctx, 'offerings:write')) {
    const [r] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(offerings)
      .where(
        and(
          eq(offerings.churchId, ctx.churchId),
          eq(offerings.status, 'verified'),
          isNull(offerings.journalId),
          isNull(offerings.deletedAt),
        ),
      );
    readyToSettleCount += Number(r?.count ?? 0);
  }

  const myNeedsAttentionCount =
    Number(myReturnedApprovals?.count ?? 0) +
    Number(myRejectedOfferings?.count ?? 0);

  const actionRequiredCount =
    approvalsAwaitingMyDecision +
    offeringsAwaitingMyVerification +
    myNeedsAttentionCount;

  return {
    unreadCount: Number(unreadRow?.count ?? 0),
    actionRequiredCount,
    summary: {
      approvalsAwaitingMyDecision,
      offeringsAwaitingMyVerification,
      myNeedsAttentionCount,
      readyToSettleCount,
    },
    items: rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      tone: r.tone as WorkflowNotificationTone,
      title: r.title,
      body: r.body,
      href: r.href,
      subjectType: r.subjectType,
      subjectId: r.subjectId,
      readAt: r.readAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function markWorkflowNotificationsRead(
  ctx: Ctx,
  body: MarkWorkflowNotificationsReadBody,
) {
  const db = getDb();
  const now = new Date();
  const conditions = [
    eq(workflowNotifications.churchId, ctx.churchId),
    eq(workflowNotifications.recipientUserId, ctx.actor.userAccountId),
    isNull(workflowNotifications.readAt),
    isNull(workflowNotifications.deletedAt),
  ];
  if (body.id) {
    conditions.push(eq(workflowNotifications.id, body.id));
  }
  await db
    .update(workflowNotifications)
    .set({
      readAt: now,
      updatedAt: now,
      updatedBy: ctx.actor.userAccountId,
    })
    .where(and(...conditions));

  return { ok: true };
}
