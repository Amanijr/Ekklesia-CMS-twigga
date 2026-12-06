import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import {
  ministryPartnerships,
  partnershipContributions,
  partnershipDueItems,
} from './db-schema';
import type {
  CreatePartnershipBody,
  ListContributionsQuery,
  ListPartnershipsQuery,
  RecordContributionBody,
} from './schemas';
import type { DueScheduleItem } from './schedule';

export async function insertPartnership(
  db: Db,
  ctx: Ctx,
  personId: string,
  body: CreatePartnershipBody,
) {
  const id = newId();
  await db.insert(ministryPartnerships).values({
    id,
    churchId: ctx.churchId,
    personId,
    organisationalUnitId: body.organisationalUnitId,
    fundId: body.fundId,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    frequency: body.frequency,
    customIntervalDays: body.customIntervalDays,
    startsOn: body.startsOn,
    endsOn: body.endsOn,
    paymentPreference: body.paymentPreference,
    memberNote: body.memberNote,
    status: 'pending',
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function getPartnership(db: Db, ctx: Ctx, id: string) {
  const [row] = await db
    .select()
    .from(ministryPartnerships)
    .where(
      and(
        eq(ministryPartnerships.id, id),
        eq(ministryPartnerships.churchId, ctx.churchId),
        isNull(ministryPartnerships.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function listPartnerships(
  db: Db,
  ctx: Ctx,
  query: ListPartnershipsQuery,
  personId?: string,
) {
  const conditions = [
    eq(ministryPartnerships.churchId, ctx.churchId),
    isNull(ministryPartnerships.deletedAt),
  ];
  if (query.status) conditions.push(eq(ministryPartnerships.status, query.status));
  if (query.organisationalUnitId) {
    conditions.push(
      eq(ministryPartnerships.organisationalUnitId, query.organisationalUnitId),
    );
  }
  if (personId) conditions.push(eq(ministryPartnerships.personId, personId));
  return db
    .select()
    .from(ministryPartnerships)
    .where(and(...conditions))
    .orderBy(desc(ministryPartnerships.createdAt))
    .limit(query.limit);
}

export async function markPartnershipApproved(
  db: Db,
  ctx: Ctx,
  id: string,
  fundId?: string,
  financeNote?: string,
) {
  const now = new Date();
  await db
    .update(ministryPartnerships)
    .set({
      status: 'active',
      approvedAt: now,
      approvedBy: ctx.actor.userAccountId,
      rejectedAt: null,
      rejectedBy: null,
      rejectionReason: null,
      ...(fundId ? { fundId } : {}),
      ...(financeNote ? { financeNote } : {}),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: now,
    })
    .where(
      and(
        eq(ministryPartnerships.id, id),
        eq(ministryPartnerships.churchId, ctx.churchId),
      ),
    );
}

export async function markPartnershipRejected(
  db: Db,
  ctx: Ctx,
  id: string,
  reason?: string,
) {
  const now = new Date();
  await db
    .update(ministryPartnerships)
    .set({
      status: 'rejected',
      rejectedAt: now,
      rejectedBy: ctx.actor.userAccountId,
      rejectionReason: reason ?? null,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: now,
    })
    .where(
      and(
        eq(ministryPartnerships.id, id),
        eq(ministryPartnerships.churchId, ctx.churchId),
      ),
    );
}

export async function insertContribution(
  db: Db,
  ctx: Ctx,
  partnershipId: string,
  body: RecordContributionBody,
  source: 'member' | 'finance',
) {
  const id = newId();
  await db.insert(partnershipContributions).values({
    id,
    churchId: ctx.churchId,
    partnershipId,
    dueItemId: body.dueItemId,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    paidOn: body.paidOn,
    paymentMethod: body.paymentMethod,
    reference: body.reference,
    note: body.note,
    source,
    status: 'pending',
    recordedBy: ctx.actor.userAccountId,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function getContribution(db: Db, ctx: Ctx, id: string) {
  const [row] = await db
    .select()
    .from(partnershipContributions)
    .where(
      and(
        eq(partnershipContributions.id, id),
        eq(partnershipContributions.churchId, ctx.churchId),
        isNull(partnershipContributions.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function listContributionsForPartnership(
  db: Db,
  ctx: Ctx,
  partnershipId: string,
  query: ListContributionsQuery,
) {
  const conditions = [
    eq(partnershipContributions.churchId, ctx.churchId),
    eq(partnershipContributions.partnershipId, partnershipId),
    isNull(partnershipContributions.deletedAt),
  ];
  if (query.status) {
    conditions.push(eq(partnershipContributions.status, query.status));
  }
  return db
    .select()
    .from(partnershipContributions)
    .where(and(...conditions))
    .orderBy(desc(partnershipContributions.paidOn))
    .limit(query.limit);
}

export async function markContributionVerified(
  db: Db,
  ctx: Ctx,
  id: string,
  journalId?: string,
) {
  const now = new Date();
  await db
    .update(partnershipContributions)
    .set({
      status: 'verified',
      verifiedAt: now,
      verifiedBy: ctx.actor.userAccountId,
      rejectedAt: null,
      rejectedBy: null,
      rejectionReason: null,
      ...(journalId ? { journalId } : {}),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: now,
    })
    .where(
      and(
        eq(partnershipContributions.id, id),
        eq(partnershipContributions.churchId, ctx.churchId),
      ),
    );
}

export async function linkContributionDueItem(
  db: Db,
  ctx: Ctx,
  contributionId: string,
  dueItemId: string,
) {
  await db
    .update(partnershipContributions)
    .set({
      dueItemId,
      updatedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
    })
    .where(
      and(
        eq(partnershipContributions.id, contributionId),
        eq(partnershipContributions.churchId, ctx.churchId),
      ),
    );
}

export async function getDueItem(db: Db, ctx: Ctx, id: string) {
  const [row] = await db
    .select()
    .from(partnershipDueItems)
    .where(
      and(
        eq(partnershipDueItems.id, id),
        eq(partnershipDueItems.churchId, ctx.churchId),
        isNull(partnershipDueItems.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function sumVerifiedAgainstDueItem(db: Db, dueItemId: string) {
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(${partnershipContributions.amountMinor}), 0)::int`,
    })
    .from(partnershipContributions)
    .where(
      and(
        eq(partnershipContributions.dueItemId, dueItemId),
        eq(partnershipContributions.status, 'verified'),
        isNull(partnershipContributions.deletedAt),
      ),
    );
  return Number(row?.total ?? 0);
}

export async function setDueItemStatus(
  db: Db,
  ctx: Ctx,
  id: string,
  status: 'open' | 'partial' | 'paid' | 'waived' | 'cancelled',
) {
  await db
    .update(partnershipDueItems)
    .set({
      status,
      updatedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
    })
    .where(
      and(
        eq(partnershipDueItems.id, id),
        eq(partnershipDueItems.churchId, ctx.churchId),
        isNull(partnershipDueItems.deletedAt),
      ),
    );
}

/** Earliest open/partial due on or before paidOn; else earliest open/partial. */
export async function findAllocatableDueItem(
  db: Db,
  ctx: Ctx,
  partnershipId: string,
  paidOn: string,
) {
  const rows = await db
    .select()
    .from(partnershipDueItems)
    .where(
      and(
        eq(partnershipDueItems.churchId, ctx.churchId),
        eq(partnershipDueItems.partnershipId, partnershipId),
        sql`${partnershipDueItems.status} in ('open', 'partial')`,
        isNull(partnershipDueItems.deletedAt),
      ),
    )
    .orderBy(asc(partnershipDueItems.dueOn))
    .limit(50);
  const onOrBefore = rows.find((r) => r.dueOn <= paidOn);
  return onOrBefore ?? rows[0] ?? null;
}

export async function markContributionRejected(
  db: Db,
  ctx: Ctx,
  id: string,
  reason?: string,
) {
  const now = new Date();
  await db
    .update(partnershipContributions)
    .set({
      status: 'rejected',
      rejectedAt: now,
      rejectedBy: ctx.actor.userAccountId,
      rejectionReason: reason ?? null,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: now,
    })
    .where(
      and(
        eq(partnershipContributions.id, id),
        eq(partnershipContributions.churchId, ctx.churchId),
      ),
    );
}

export async function findDuplicateContribution(
  db: Db,
  ctx: Ctx,
  partnershipId: string,
  reference: string,
) {
  const [row] = await db
    .select()
    .from(partnershipContributions)
    .where(
      and(
        eq(partnershipContributions.churchId, ctx.churchId),
        eq(partnershipContributions.partnershipId, partnershipId),
        eq(partnershipContributions.reference, reference),
        isNull(partnershipContributions.deletedAt),
        sql`${partnershipContributions.status} <> 'rejected'`,
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function listPendingContributions(db: Db, ctx: Ctx, limit: number) {
  return db
    .select()
    .from(partnershipContributions)
    .where(
      and(
        eq(partnershipContributions.churchId, ctx.churchId),
        eq(partnershipContributions.status, 'pending'),
        isNull(partnershipContributions.deletedAt),
      ),
    )
    .orderBy(desc(partnershipContributions.createdAt))
    .limit(limit);
}

/** Active partner count + commitment + verified received for a ministry. */
export async function ministryPartnershipStats(
  db: Db,
  ctx: Ctx,
  organisationalUnitId: string,
) {
  const [partners] = await db
    .select({
      partnerCount: sql<number>`count(distinct ${ministryPartnerships.personId})::int`,
      expectedMinor: sql<number>`coalesce(sum(${ministryPartnerships.amountMinor}), 0)::int`,
      currency: sql<string>`coalesce(min(${ministryPartnerships.currency}), 'TZS')`,
    })
    .from(ministryPartnerships)
    .where(
      and(
        eq(ministryPartnerships.churchId, ctx.churchId),
        eq(ministryPartnerships.organisationalUnitId, organisationalUnitId),
        eq(ministryPartnerships.status, 'active'),
        isNull(ministryPartnerships.deletedAt),
      ),
    );

  const [received] = await db
    .select({
      receivedMinor: sql<number>`coalesce(sum(${partnershipContributions.amountMinor}), 0)::int`,
    })
    .from(partnershipContributions)
    .innerJoin(
      ministryPartnerships,
      eq(partnershipContributions.partnershipId, ministryPartnerships.id),
    )
    .where(
      and(
        eq(partnershipContributions.churchId, ctx.churchId),
        eq(ministryPartnerships.organisationalUnitId, organisationalUnitId),
        eq(partnershipContributions.status, 'verified'),
        isNull(partnershipContributions.deletedAt),
        isNull(ministryPartnerships.deletedAt),
      ),
    );

  return {
    partnerCount: Number(partners?.partnerCount ?? 0),
    expectedMinor: Number(partners?.expectedMinor ?? 0),
    receivedMinor: Number(received?.receivedMinor ?? 0),
    currency: partners?.currency ?? 'TZS',
  };
}

export async function insertDueItemsIdempotent(
  db: Db,
  ctx: Ctx,
  partnershipId: string,
  items: DueScheduleItem[],
): Promise<number> {
  if (items.length === 0) return 0;
  const existing = await db
    .select({ periodKey: partnershipDueItems.periodKey })
    .from(partnershipDueItems)
    .where(
      and(
        eq(partnershipDueItems.churchId, ctx.churchId),
        eq(partnershipDueItems.partnershipId, partnershipId),
        isNull(partnershipDueItems.deletedAt),
      ),
    );
  const have = new Set(existing.map((r) => r.periodKey));
  const fresh = items.filter((i) => !have.has(i.periodKey));
  if (fresh.length === 0) return 0;
  await db.insert(partnershipDueItems).values(
    fresh.map((item) => ({
      id: newId(),
      churchId: ctx.churchId,
      partnershipId,
      dueOn: item.dueOn,
      amountMinor: item.amountMinor,
      currency: item.currency,
      status: 'open',
      periodKey: item.periodKey,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    })),
  );
  return fresh.length;
}

export async function listDueItemsForPartnership(
  db: Db,
  ctx: Ctx,
  partnershipId: string,
  limit: number,
) {
  return db
    .select()
    .from(partnershipDueItems)
    .where(
      and(
        eq(partnershipDueItems.churchId, ctx.churchId),
        eq(partnershipDueItems.partnershipId, partnershipId),
        isNull(partnershipDueItems.deletedAt),
      ),
    )
    .orderBy(asc(partnershipDueItems.dueOn))
    .limit(limit);
}

export async function cancelOpenFutureDueItems(
  db: Db,
  ctx: Ctx,
  partnershipId: string,
  fromDueOn: string,
) {
  const now = new Date();
  await db
    .update(partnershipDueItems)
    .set({
      status: 'cancelled',
      updatedAt: now,
      updatedBy: ctx.actor.userAccountId,
    })
    .where(
      and(
        eq(partnershipDueItems.churchId, ctx.churchId),
        eq(partnershipDueItems.partnershipId, partnershipId),
        eq(partnershipDueItems.status, 'open'),
        sql`${partnershipDueItems.dueOn} >= ${fromDueOn}`,
        isNull(partnershipDueItems.deletedAt),
      ),
    );
}

export async function setPartnershipStatus(
  db: Db,
  ctx: Ctx,
  id: string,
  status: 'active' | 'paused' | 'ended',
) {
  const now = new Date();
  await db
    .update(ministryPartnerships)
    .set({
      status,
      updatedAt: now,
      updatedBy: ctx.actor.userAccountId,
    })
    .where(
      and(
        eq(ministryPartnerships.id, id),
        eq(ministryPartnerships.churchId, ctx.churchId),
        isNull(ministryPartnerships.deletedAt),
      ),
    );
}
