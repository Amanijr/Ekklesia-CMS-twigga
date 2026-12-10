import { churchCollection } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { findIdentityAccountById } from '@/platform/auth/identity-twigga';
import {
  isAssignmentEffective,
  isDelegationGrantActive,
} from '@/platform/auth/effective-grants-logic';
import { findOrganisationUserTwigga } from '@/modules/people/organisation-users-twigga';

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function permissionCodesOf(fields: Record<string, unknown>): string[] {
  if (!Array.isArray(fields.permissionCodes)) return [];
  return fields.permissionCodes.filter((c): c is string => typeof c === 'string');
}

export async function resolveChurchUserNamesTwigga(
  churchId: string,
  userIds: readonly string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(userIds.filter(Boolean))];
  const map = new Map<string, string>();
  for (const userAccountId of unique) {
    const org = await findOrganisationUserTwigga(churchId, userAccountId);
    if (!org) continue;
    let label: string | null = null;
    if (org.personId) {
      const person = await twiggaGetDocument(
        churchCollection(churchId, 'people'),
        org.personId,
      );
      if (person && String(person.churchId) === churchId && !person.deletedAt) {
        label =
          asString(person.displayName)?.trim() ||
          asString(person.fullName)?.trim() ||
          null;
      }
    }
    if (!label) {
      const account = await findIdentityAccountById(userAccountId);
      if (account?.email) label = account.email.split('@')[0] ?? null;
    }
    if (label) map.set(userAccountId, label);
  }
  return map;
}

export async function findUsersWithAnyPermissionTwigga(
  churchId: string,
  permissionCodes: readonly string[],
  excludeUserIds: readonly string[] = [],
): Promise<string[]> {
  if (permissionCodes.length === 0) return [];
  const excluded = new Set(excludeUserIds);
  const now = new Date();
  const recipients = new Set<string>();
  const wanted = new Set(permissionCodes);

  const roles = await twiggaQueryDocuments(churchCollection(churchId, 'roles'), {
    limit: 200,
  });
  const matchingRoleIds = new Set(
    roles
      .filter((r) => !r.fields.deletedAt)
      .filter((r) => permissionCodesOf(r.fields).some((code) => wanted.has(code)))
      .map((r) => String(r.fields.id ?? r.id)),
  );

  const assignments = await twiggaQueryDocuments(
    churchCollection(churchId, 'role_assignments'),
    { limit: 500 },
  );
  for (const row of assignments) {
    if (row.fields.deletedAt) continue;
    if (String(row.fields.churchId) !== churchId) continue;
    if (!matchingRoleIds.has(String(row.fields.roleId))) continue;
    const userAccountId = String(row.fields.userAccountId ?? '');
    if (!userAccountId || excluded.has(userAccountId)) continue;
    const from = new Date(String(row.fields.effectiveFrom));
    const to = row.fields.effectiveTo
      ? new Date(String(row.fields.effectiveTo))
      : null;
    if (!isAssignmentEffective(from, to, now)) continue;
    const org = await findOrganisationUserTwigga(churchId, userAccountId, {
      activeOnly: true,
    });
    if (!org) continue;
    recipients.add(userAccountId);
  }

  const delegations = await twiggaQueryDocuments(
    churchCollection(churchId, 'delegations'),
    { limit: 200 },
  );
  for (const d of delegations) {
    if (d.fields.deletedAt) continue;
    if (String(d.fields.churchId) !== churchId) continue;
    const delegateUserId = String(d.fields.delegateUserId ?? '');
    if (!delegateUserId || excluded.has(delegateUserId)) continue;
    const status = String(d.fields.status ?? '');
    const from = new Date(String(d.fields.effectiveFrom));
    const to = d.fields.effectiveTo
      ? new Date(String(d.fields.effectiveTo))
      : null;
    if (!isDelegationGrantActive(status, from, to, now)) continue;
    const grants = Array.isArray(d.fields.grants) ? d.fields.grants : [];
    if (grants.some((g) => typeof g === 'string' && wanted.has(g))) {
      recipients.add(delegateUserId);
    }
  }

  return [...recipients];
}

export async function workflowSmsTargetTwigga(
  churchId: string,
  recipientUserId: string,
): Promise<{
  personId: string | null;
  phone: string | null;
  preferredLocale: string | null;
  smsOptIn: boolean;
} | null> {
  const org = await findOrganisationUserTwigga(churchId, recipientUserId, {
    activeOnly: true,
  });
  if (!org) return null;
  const account = await findIdentityAccountById(recipientUserId);
  let preferredLocale: string | null = null;
  let phone = account?.phoneE164?.trim() || org.phoneE164?.trim() || null;
  let smsOptIn = true;
  if (org.personId) {
    const person = await twiggaGetDocument(
      churchCollection(churchId, 'people'),
      org.personId,
    );
    if (person && String(person.churchId) === churchId) {
      preferredLocale = asString(person.preferredLocale);
      if (!phone && Array.isArray(person.contacts)) {
        const contacts = person.contacts.filter(
          (c): c is Record<string, unknown> => !!c && typeof c === 'object',
        );
        const phones = contacts
          .filter((c) => !c.deletedAt && c.channel === 'phone')
          .sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)));
        phone = asString(phones[0]?.value)?.trim() || null;
      }
    }
    const prefs = await twiggaQueryDocuments(
      churchCollection(churchId, 'communication_preferences'),
      { limit: 200 },
    );
    const pref = prefs.find(
      (r) =>
        !r.fields.deletedAt &&
        String(r.fields.personId) === org.personId &&
        String(r.fields.churchId) === churchId,
    );
    if (pref?.fields.smsOptIn === false) smsOptIn = false;
  }
  return {
    personId: org.personId,
    phone,
    preferredLocale,
    smsOptIn,
  };
}

export async function insertWorkflowNotificationsTwigga(input: {
  churchId: string;
  actorUserId: string;
  recipientUserIds: readonly string[];
  kind: string;
  tone: string;
  title: string;
  body: string;
  href: string;
  subjectType?: string;
  subjectId?: string;
}) {
  const now = new Date().toISOString();
  for (const recipientUserId of input.recipientUserIds) {
    const id = newId();
    await twiggaSetDocument(
      churchCollection(input.churchId, 'workflow_notifications'),
      id,
      {
        id,
        churchId: input.churchId,
        recipientUserId,
        actorUserId: input.actorUserId,
        kind: input.kind,
        tone: input.tone,
        title: input.title.slice(0, 200),
        body: input.body.slice(0, 500),
        href: input.href,
        subjectType: input.subjectType ?? null,
        subjectId: input.subjectId ?? null,
        readAt: null,
        createdAt: now,
        updatedAt: now,
        createdBy: input.actorUserId,
        updatedBy: input.actorUserId,
        deletedAt: null,
      },
    );
  }
}

export async function listWorkflowNotificationsTwigga(
  churchId: string,
  userId: string,
  limit: number,
) {
  const rows = await twiggaQueryDocuments(
    churchCollection(churchId, 'workflow_notifications'),
    { limit: 500 },
  );
  const mine = rows
    .map((r) => r.fields)
    .filter(
      (f) =>
        !f.deletedAt &&
        String(f.churchId) === churchId &&
        String(f.recipientUserId) === userId,
    )
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return {
    unreadCount: mine.filter((f) => !f.readAt).length,
    items: mine.slice(0, limit),
  };
}

export async function markWorkflowNotificationsReadTwigga(
  churchId: string,
  userId: string,
  id?: string,
) {
  const rows = await twiggaQueryDocuments(
    churchCollection(churchId, 'workflow_notifications'),
    { limit: 500 },
  );
  const now = new Date().toISOString();
  for (const row of rows) {
    const f = row.fields;
    if (f.deletedAt || f.readAt) continue;
    if (String(f.churchId) !== churchId) continue;
    if (String(f.recipientUserId) !== userId) continue;
    if (id && String(f.id ?? row.id) !== id) continue;
    await twiggaSetDocument(
      churchCollection(churchId, 'workflow_notifications'),
      String(f.id ?? row.id),
      {
        ...f,
        readAt: now,
        updatedAt: now,
        updatedBy: userId,
      },
    );
  }
}

export async function countApprovalsForWorkflowTwigga(
  churchId: string,
  userId: string,
  decidableTypes: readonly string[],
) {
  const rows = await twiggaQueryDocuments(
    churchCollection(churchId, 'approval_requests'),
    { limit: 500 },
  );
  const live = rows
    .map((r) => r.fields)
    .filter((f) => !f.deletedAt && String(f.churchId) === churchId);
  const approvalsAwaitingMyDecision =
    decidableTypes.length === 0
      ? 0
      : live.filter(
          (f) =>
            f.status === 'pending' &&
            decidableTypes.includes(String(f.subjectType)) &&
            String(f.requestedByUserId) !== userId,
        ).length;
  const myReturnedApprovals = live.filter(
    (f) =>
      String(f.requestedByUserId) === userId &&
      (f.status === 'changes_requested' || f.status === 'rejected'),
  ).length;
  return { approvalsAwaitingMyDecision, myReturnedApprovals };
}
