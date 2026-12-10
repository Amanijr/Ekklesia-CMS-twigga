import { createHash } from 'node:crypto';
import { z } from 'zod';
import { fillOutbound, outboundMessages } from '@/i18n/outbound-messages';
import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { getNotifyAdapter } from '@/platform/notify';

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
  
    const { resolveChurchUserNamesTwigga } = await import(
      './workflow-notifications-twigga'
    );
    return resolveChurchUserNamesTwigga(churchId, unique);
}

/** Find active church users holding any of `permissionCodes`, excluding `excludeUserIds` (SoD). */
export async function findUsersWithAnyPermission(
  db: Db,
  churchId: string,
  permissionCodes: readonly string[],
  excludeUserIds: readonly string[] = [],
): Promise<string[]> {
  if (permissionCodes.length === 0) return [];
  
    const { findUsersWithAnyPermissionTwigga } = await import(
      './workflow-notifications-twigga'
    );
    return findUsersWithAnyPermissionTwigga(
      churchId,
      permissionCodes,
      excludeUserIds,
    );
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
    const { workflowSmsTargetTwigga } = await import(
      './workflow-notifications-twigga'
    );
    const target = await workflowSmsTargetTwigga(
      input.ctx.churchId,
      input.recipientUserId,
    );
    if (!target || !target.smsOptIn || !target.phone) return;
    const copy = outboundMessages(target.preferredLocale ?? input.ctx.locale);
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
      to: target.phone,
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

    const { insertWorkflowNotificationsTwigga } = await import(
        './workflow-notifications-twigga'
      );
      await insertWorkflowNotificationsTwigga({
        churchId: input.ctx.churchId,
        actorUserId: input.ctx.actor.userAccountId,
        recipientUserIds: uniqueRecipients,
        kind: input.kind,
        tone: input.tone,
        title: input.title,
        body: input.body,
        href: input.href,
        subjectType: input.subjectType,
        subjectId: input.subjectId,
      });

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
  const userId = ctx.actor.userAccountId;
  const bounded = Math.min(Math.max(limit, 1), 50);
  const tw = await import('./workflow-notifications-twigga');
  const listed = await tw.listWorkflowNotificationsTwigga(
    ctx.churchId,
    userId,
    bounded,
  );
  const decidableTypes = [
    'expense',
    'budget',
    'project',
    'announcement',
    'pastoral_content',
    'appointment_request',
  ].filter((t) => canActorDecideSubject(ctx, t));
  const counts = await tw.countApprovalsForWorkflowTwigga(
    ctx.churchId,
    userId,
    decidableTypes,
  );
  const ops = await import('@/modules/finance/ops-twigga');
  const financeCounts = await ops.countFinanceWorkflowTwigga(ctx);
  const offeringsAwaitingMyVerification =
    financeCounts.offeringsAwaitingMyVerification;
  const readyToSettleCount = financeCounts.readyToSettleCount;
  const myNeedsAttentionCount =
    counts.myReturnedApprovals + financeCounts.myRejectedOfferings;
  const actionRequiredCount =
    counts.approvalsAwaitingMyDecision +
    offeringsAwaitingMyVerification +
    myNeedsAttentionCount;
  return {
    unreadCount: listed.unreadCount,
    actionRequiredCount,
    summary: {
      approvalsAwaitingMyDecision: counts.approvalsAwaitingMyDecision,
      offeringsAwaitingMyVerification,
      myNeedsAttentionCount,
      readyToSettleCount,
    },
    items: listed.items.map((r) => ({
      id: String(r.id),
      kind: String(r.kind ?? ''),
      tone: String(r.tone ?? 'info') as WorkflowNotificationTone,
      title: String(r.title ?? ''),
      body: String(r.body ?? ''),
      href: String(r.href ?? ''),
      subjectType: typeof r.subjectType === 'string' ? r.subjectType : null,
      subjectId: typeof r.subjectId === 'string' ? r.subjectId : null,
      readAt: r.readAt ? new Date(String(r.readAt)).toISOString() : null,
      createdAt: new Date(String(r.createdAt)).toISOString(),
    })),
  };
}

export async function markWorkflowNotificationsRead(
  ctx: Ctx,
  body: MarkWorkflowNotificationsReadBody,
) {
  const { markWorkflowNotificationsReadTwigga } = await import(
    './workflow-notifications-twigga'
  );
  await markWorkflowNotificationsReadTwigga(
    ctx.churchId,
    ctx.actor.userAccountId,
    body.id,
  );
  return { ok: true };
}
