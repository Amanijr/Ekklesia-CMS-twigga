import { and, desc, eq, isNull } from 'drizzle-orm';

import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { people } from '@/modules/people/db-schema';
import type { FinancialQueryStatus } from './constants';
import { memberFinancialQueries } from './db-schema';
import type { CreateFinancialQueryBody } from './schemas';

export async function listQueriesForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  limit: number,
) {
  return db
    .select()
    .from(memberFinancialQueries)
    .where(
      and(
        eq(memberFinancialQueries.churchId, ctx.churchId),
        eq(memberFinancialQueries.personId, personId),
        isNull(memberFinancialQueries.deletedAt),
      ),
    )
    .orderBy(desc(memberFinancialQueries.createdAt))
    .limit(limit);
}

export async function insertFinancialQuery(
  db: Db,
  ctx: Ctx,
  personId: string,
  body: CreateFinancialQueryBody,
) {
  const id = newId();
  await db.insert(memberFinancialQueries).values({
    id,
    churchId: ctx.churchId,
    personId,
    category: body.category,
    subjectType: body.subjectType ?? null,
    subjectId: body.subjectId ?? null,
    message: body.message,
    status: 'open',
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function getQueryForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  id: string,
) {
  const [row] = await db
    .select()
    .from(memberFinancialQueries)
    .where(
      and(
        eq(memberFinancialQueries.id, id),
        eq(memberFinancialQueries.churchId, ctx.churchId),
        eq(memberFinancialQueries.personId, personId),
        isNull(memberFinancialQueries.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function getQueryInChurch(db: Db, ctx: Ctx, id: string) {
  const [row] = await db
    .select()
    .from(memberFinancialQueries)
    .where(
      and(
        eq(memberFinancialQueries.id, id),
        eq(memberFinancialQueries.churchId, ctx.churchId),
        isNull(memberFinancialQueries.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function listQueriesForChurch(
  db: Db,
  ctx: Ctx,
  opts: { status?: FinancialQueryStatus; limit: number },
) {
  const conditions = [
    eq(memberFinancialQueries.churchId, ctx.churchId),
    isNull(memberFinancialQueries.deletedAt),
  ];
  if (opts.status) {
    conditions.push(eq(memberFinancialQueries.status, opts.status));
  }
  return db
    .select({
      query: memberFinancialQueries,
      personDisplayName: people.displayName,
    })
    .from(memberFinancialQueries)
    .innerJoin(people, eq(people.id, memberFinancialQueries.personId))
    .where(and(...conditions))
    .orderBy(desc(memberFinancialQueries.createdAt))
    .limit(opts.limit);
}

export async function updateFinancialQueryStatus(
  db: Db,
  ctx: Ctx,
  id: string,
  input: {
    status: FinancialQueryStatus;
    resolutionNote?: string | null;
    clearResolution?: boolean;
  },
) {
  const now = new Date();
  const resolving =
    input.status === 'resolved' || input.status === 'rejected';
  await db
    .update(memberFinancialQueries)
    .set({
      status: input.status,
      ...(input.clearResolution
        ? {
            resolutionNote: null,
            resolvedAt: null,
            resolvedBy: null,
          }
        : resolving
          ? {
              resolutionNote: input.resolutionNote ?? null,
              resolvedAt: now,
              resolvedBy: ctx.actor.userAccountId,
            }
          : input.resolutionNote !== undefined
            ? { resolutionNote: input.resolutionNote }
            : {}),
      updatedAt: now,
      updatedBy: ctx.actor.userAccountId,
    })
    .where(
      and(
        eq(memberFinancialQueries.id, id),
        eq(memberFinancialQueries.churchId, ctx.churchId),
        isNull(memberFinancialQueries.deletedAt),
      ),
    );
}
