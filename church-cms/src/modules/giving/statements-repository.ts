import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import {
  financeCategories,
  offerings,
  projectContributions,
  projects,
} from '@/modules/finance/db-schema';
import {
  ministryPartnerships,
  partnershipContributions,
} from '@/modules/partnerships/db-schema';
import { memberGivingStatements } from './db-schema';
import type { StatementSnapshot } from './statement-types';

export async function listAttributedOfferingsInPeriod(
  db: Db,
  ctx: Ctx,
  personId: string,
  periodFrom: string,
  periodTo: string,
) {
  return db
    .select({
      id: offerings.id,
      serviceDate: offerings.serviceDate,
      amountMinor: offerings.amountMinor,
      currency: offerings.currency,
      categoryCode: financeCategories.code,
      categoryName: financeCategories.name,
    })
    .from(offerings)
    .leftJoin(
      financeCategories,
      and(
        eq(financeCategories.id, offerings.categoryId),
        eq(financeCategories.churchId, ctx.churchId),
      ),
    )
    .where(
      and(
        eq(offerings.churchId, ctx.churchId),
        isNull(offerings.deletedAt),
        eq(offerings.personId, personId),
        sql`${offerings.status} in ('verified', 'posted')`,
        sql`${offerings.serviceDate} >= ${periodFrom}`,
        sql`${offerings.serviceDate} <= ${periodTo}`,
      ),
    )
    .orderBy(desc(offerings.serviceDate));
}

export async function listVerifiedPartnershipContributionsInPeriod(
  db: Db,
  ctx: Ctx,
  personId: string,
  periodFrom: string,
  periodTo: string,
) {
  return db
    .select({
      id: partnershipContributions.id,
      paidOn: partnershipContributions.paidOn,
      amountMinor: partnershipContributions.amountMinor,
      currency: partnershipContributions.currency,
    })
    .from(partnershipContributions)
    .innerJoin(
      ministryPartnerships,
      eq(ministryPartnerships.id, partnershipContributions.partnershipId),
    )
    .where(
      and(
        eq(partnershipContributions.churchId, ctx.churchId),
        isNull(partnershipContributions.deletedAt),
        eq(partnershipContributions.status, 'verified'),
        eq(ministryPartnerships.personId, personId),
        isNull(ministryPartnerships.deletedAt),
        sql`${partnershipContributions.paidOn} >= ${periodFrom}`,
        sql`${partnershipContributions.paidOn} <= ${periodTo}`,
      ),
    )
    .orderBy(desc(partnershipContributions.paidOn));
}

export async function listPostedProjectContributionsInPeriod(
  db: Db,
  ctx: Ctx,
  personId: string,
  periodFrom: string,
  periodTo: string,
) {
  return db
    .select({
      id: projectContributions.id,
      contributedOn: projectContributions.contributedOn,
      amountMinor: projectContributions.amountMinor,
      currency: projectContributions.currency,
      projectName: projects.name,
      projectCode: projects.code,
    })
    .from(projectContributions)
    .innerJoin(projects, eq(projects.id, projectContributions.projectId))
    .where(
      and(
        eq(projects.churchId, ctx.churchId),
        isNull(projects.deletedAt),
        isNull(projectContributions.deletedAt),
        eq(projectContributions.personId, personId),
        eq(projectContributions.status, 'posted'),
        sql`${projectContributions.contributedOn} >= ${periodFrom}`,
        sql`${projectContributions.contributedOn} <= ${periodTo}`,
      ),
    )
    .orderBy(desc(projectContributions.contributedOn));
}

export async function insertGivingStatement(
  db: Db,
  ctx: Ctx,
  personId: string,
  snapshot: StatementSnapshot,
) {
  const id = newId();
  await db.insert(memberGivingStatements).values({
    id,
    churchId: ctx.churchId,
    personId,
    periodFrom: snapshot.periodFrom,
    periodTo: snapshot.periodTo,
    lineCount: snapshot.lines.length,
    snapshot,
    generatedAt: new Date(snapshot.generatedAt),
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function listGivingStatementsForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  limit: number,
) {
  return db
    .select()
    .from(memberGivingStatements)
    .where(
      and(
        eq(memberGivingStatements.churchId, ctx.churchId),
        eq(memberGivingStatements.personId, personId),
        isNull(memberGivingStatements.deletedAt),
      ),
    )
    .orderBy(desc(memberGivingStatements.generatedAt))
    .limit(limit);
}

export async function getGivingStatementForPerson(
  db: Db,
  ctx: Ctx,
  personId: string,
  id: string,
) {
  const [row] = await db
    .select()
    .from(memberGivingStatements)
    .where(
      and(
        eq(memberGivingStatements.id, id),
        eq(memberGivingStatements.churchId, ctx.churchId),
        eq(memberGivingStatements.personId, personId),
        isNull(memberGivingStatements.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}
