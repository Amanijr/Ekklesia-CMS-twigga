import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { roles, userRoleAssignments } from '@/modules/access-control/db-schema';
import { organisationalUnits } from '@/modules/organisation/db-schema';
import {
  organisationUsers,
  people,
  personContacts,
} from '@/modules/people/db-schema';
import { PASTOR_ROLE_CODES, type ServiceStatus, type ServiceType } from './constants';
import { memberServiceRequests } from './db-schema';
import type { CreateServiceRequestBody } from './schemas';

export type OfferedSlot = {
  id: string;
  startsAt: string;
  endsAt?: string;
};

export type ServiceRequestRow = typeof memberServiceRequests.$inferSelect;

export async function insertRequest(
  db: Db,
  ctx: Ctx,
  input: {
    body: CreateServiceRequestBody;
    requesterPersonId: string;
    status: ServiceStatus;
    assigneeUserId?: string | null;
  },
): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(memberServiceRequests).values({
    id,
    churchId: ctx.churchId,
    serviceType: input.body.serviceType,
    status: input.status,
    requesterPersonId: input.requesterPersonId,
    requesterUserId: ctx.actor.userAccountId,
    assigneePersonId: input.body.assigneePersonId ?? null,
    assigneeUserId: input.assigneeUserId ?? null,
    organisationalUnitId: input.body.organisationalUnitId ?? null,
    title: input.body.title ?? null,
    body: input.body.body ?? null,
    memberNote: input.body.memberNote ?? input.body.body ?? null,
    preferredTiming: input.body.preferredTiming ?? null,
    visitKind: input.body.visitKind ?? null,
    letterPurpose: input.body.letterPurpose ?? null,
    aidKind: input.body.aidKind ?? null,
    amountMinor: input.body.amountMinor ?? null,
    currency: input.body.currency ?? 'TZS',
    offeredSlots: [],
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function getRequest(
  db: Db,
  ctx: Ctx,
  id: string,
): Promise<ServiceRequestRow | null> {
  const [row] = await db
    .select()
    .from(memberServiceRequests)
    .where(
      and(
        eq(memberServiceRequests.id, id),
        eq(memberServiceRequests.churchId, ctx.churchId),
        isNull(memberServiceRequests.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function listMyRequests(
  db: Db,
  ctx: Ctx,
  requesterPersonId: string,
  limit: number,
): Promise<ServiceRequestRow[]> {
  return db
    .select()
    .from(memberServiceRequests)
    .where(
      and(
        eq(memberServiceRequests.churchId, ctx.churchId),
        eq(memberServiceRequests.requesterPersonId, requesterPersonId),
        isNull(memberServiceRequests.deletedAt),
      ),
    )
    .orderBy(desc(memberServiceRequests.createdAt))
    .limit(limit);
}

export async function listStaffRequests(
  db: Db,
  ctx: Ctx,
  query: {
    status?: ServiceStatus;
    type?: ServiceType;
    limit: number;
    assigneeUserId?: string;
    awaitingFinanceOnly?: boolean;
  },
): Promise<ServiceRequestRow[]> {
  const conditions = [
    eq(memberServiceRequests.churchId, ctx.churchId),
    isNull(memberServiceRequests.deletedAt),
  ];
  if (query.awaitingFinanceOnly) {
    conditions.push(eq(memberServiceRequests.status, 'awaiting_finance'));
    conditions.push(eq(memberServiceRequests.serviceType, 'financial_aid'));
  } else {
    if (query.status) conditions.push(eq(memberServiceRequests.status, query.status));
    if (query.type) conditions.push(eq(memberServiceRequests.serviceType, query.type));
    if (query.assigneeUserId) {
      conditions.push(eq(memberServiceRequests.assigneeUserId, query.assigneeUserId));
    }
  }
  return db
    .select()
    .from(memberServiceRequests)
    .where(and(...conditions))
    .orderBy(desc(memberServiceRequests.createdAt))
    .limit(query.limit);
}

export async function updateRequest(
  db: Db,
  ctx: Ctx,
  id: string,
  patch: Partial<{
    status: ServiceStatus;
    offeredSlots: OfferedSlot[];
    selectedSlotId: string | null;
    scheduledStartsAt: Date | null;
    scheduledEndsAt: Date | null;
    reviewerNote: string | null;
    reviewedByUserId: string | null;
    reviewedAt: Date | null;
    departmentDecidedByUserId: string | null;
    departmentDecidedAt: Date | null;
    linkedExpenseId: string | null;
    deletedAt: Date | null;
  }>,
): Promise<void> {
  await db
    .update(memberServiceRequests)
    .set({
      ...patch,
      updatedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
    })
    .where(
      and(
        eq(memberServiceRequests.id, id),
        eq(memberServiceRequests.churchId, ctx.churchId),
        isNull(memberServiceRequests.deletedAt),
      ),
    );
}

export async function listBookablePastors(
  db: Db,
  ctx: Ctx,
): Promise<
  Array<{
    personId: string;
    userAccountId: string;
    displayName: string;
    roleCodes: string[];
  }>
> {
  const rows = await db
    .select({
      userAccountId: userRoleAssignments.userAccountId,
      roleCode: roles.code,
      personId: organisationUsers.personId,
      displayName: people.displayName,
    })
    .from(userRoleAssignments)
    .innerJoin(roles, eq(roles.id, userRoleAssignments.roleId))
    .innerJoin(
      organisationUsers,
      and(
        eq(organisationUsers.userAccountId, userRoleAssignments.userAccountId),
        eq(organisationUsers.churchId, ctx.churchId),
        isNull(organisationUsers.deletedAt),
      ),
    )
    .leftJoin(people, eq(people.id, organisationUsers.personId))
    .where(
      and(
        eq(userRoleAssignments.churchId, ctx.churchId),
        isNull(userRoleAssignments.deletedAt),
        inArray(roles.code, [...PASTOR_ROLE_CODES]),
        sql`(${userRoleAssignments.effectiveTo} IS NULL OR ${userRoleAssignments.effectiveTo} > now())`,
      ),
    );

  const map = new Map<
    string,
    {
      personId: string;
      userAccountId: string;
      displayName: string;
      roleCodes: string[];
    }
  >();
  for (const r of rows) {
    if (!r.personId) continue;
    const existing = map.get(r.personId);
    if (existing) {
      if (!existing.roleCodes.includes(r.roleCode)) {
        existing.roleCodes.push(r.roleCode);
      }
    } else {
      map.set(r.personId, {
        personId: r.personId,
        userAccountId: r.userAccountId,
        displayName: r.displayName ?? 'Pastor',
        roleCodes: [r.roleCode],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    a.displayName.localeCompare(b.displayName),
  );
}

export async function findUserIdForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ userAccountId: organisationUsers.userAccountId })
    .from(organisationUsers)
    .where(
      and(
        eq(organisationUsers.churchId, ctx.churchId),
        eq(organisationUsers.personId, personId),
        isNull(organisationUsers.deletedAt),
      ),
    )
    .limit(1);
  return row?.userAccountId ?? null;
}

export async function getPersonContactPhone(
  db: Db,
  personId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ value: personContacts.value })
    .from(personContacts)
    .where(
      and(
        eq(personContacts.personId, personId),
        eq(personContacts.channel, 'phone'),
        isNull(personContacts.deletedAt),
      ),
    )
    .orderBy(desc(personContacts.isPrimary))
    .limit(1);
  return row?.value ?? null;
}

export async function listActiveUnits(
  db: Db,
  ctx: Ctx,
): Promise<Array<{ id: string; name: string }>> {
  const rows = await db
    .select({
      id: organisationalUnits.id,
      name: organisationalUnits.name,
    })
    .from(organisationalUnits)
    .where(
      and(
        eq(organisationalUnits.churchId, ctx.churchId),
        eq(organisationalUnits.status, 'active'),
        isNull(organisationalUnits.deletedAt),
      ),
    )
    .orderBy(asc(organisationalUnits.name))
    .limit(100);
  return rows;
}

export async function countByStatus(
  db: Db,
  ctx: Ctx,
  status: ServiceStatus,
  serviceType?: ServiceType,
): Promise<number> {
  const conditions = [
    eq(memberServiceRequests.churchId, ctx.churchId),
    eq(memberServiceRequests.status, status),
    isNull(memberServiceRequests.deletedAt),
  ];
  if (serviceType) {
    conditions.push(eq(memberServiceRequests.serviceType, serviceType));
  }
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(memberServiceRequests)
    .where(and(...conditions));
  return Number(row?.count ?? 0);
}
