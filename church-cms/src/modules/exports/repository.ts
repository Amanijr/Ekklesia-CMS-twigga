import { and, asc, desc, eq, gte, isNull, lte, sql } from 'drizzle-orm';

import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { attendanceDayAggregates } from '@/modules/events/db-schema';
import {
  accounts,
  expenses,
  journalLines,
  journals,
  offerings,
  pledges,
} from '@/modules/finance/db-schema';
import { memberFinancialQueries } from '@/modules/giving/db-schema';
import { memberships } from '@/modules/membership/db-schema';
import {
  ministryPartnerships,
  partnershipContributions,
} from '@/modules/partnerships/db-schema';
import { people } from '@/modules/people/db-schema';
import { EXPORT_ROW_CAP } from './constants';
import type { ExportKind } from './constants';

export async function exportPeopleRows(db: Db, ctx: Ctx) {
  return db
    .select({
      personId: people.id,
      displayName: people.displayName,
      fullName: people.fullName,
      preferredLocale: people.preferredLocale,
      directoryOptIn: people.directoryOptIn,
      membershipStatus: memberships.status,
      membershipType: memberships.membershipType,
      effectiveFrom: memberships.effectiveFrom,
    })
    .from(memberships)
    .innerJoin(people, eq(people.id, memberships.personId))
    .where(
      and(
        eq(memberships.churchId, ctx.churchId),
        isNull(memberships.deletedAt),
        isNull(people.deletedAt),
      ),
    )
    .orderBy(asc(people.displayName))
    .limit(EXPORT_ROW_CAP);
}

export async function exportAttendanceRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  return db
    .select({
      serviceDate: attendanceDayAggregates.serviceDate,
      totalCount: attendanceDayAggregates.totalCount,
      breakdown: attendanceDayAggregates.breakdown,
    })
    .from(attendanceDayAggregates)
    .where(
      and(
        eq(attendanceDayAggregates.churchId, ctx.churchId),
        gte(attendanceDayAggregates.serviceDate, from),
        lte(attendanceDayAggregates.serviceDate, to),
        isNull(attendanceDayAggregates.deletedAt),
      ),
    )
    .orderBy(asc(attendanceDayAggregates.serviceDate))
    .limit(EXPORT_ROW_CAP);
}

export async function exportFinanceOfferingRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  return db
    .select({
      id: offerings.id,
      serviceDate: offerings.serviceDate,
      amountMinor: offerings.amountMinor,
      currency: offerings.currency,
      status: offerings.status,
      fundId: offerings.fundId,
      categoryId: offerings.categoryId,
      financialAccountId: offerings.financialAccountId,
      paymentMethod: offerings.paymentMethod,
      reference: offerings.reference,
      journalId: offerings.journalId,
      personId: offerings.personId,
    })
    .from(offerings)
    .where(
      and(
        eq(offerings.churchId, ctx.churchId),
        gte(offerings.serviceDate, from),
        lte(offerings.serviceDate, to),
        isNull(offerings.deletedAt),
      ),
    )
    .orderBy(asc(offerings.serviceDate))
    .limit(EXPORT_ROW_CAP);
}

export async function exportFinanceExpenseRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  return db
    .select({
      id: expenses.id,
      expenseDate: expenses.expenseDate,
      amountMinor: expenses.amountMinor,
      currency: expenses.currency,
      status: expenses.status,
      purpose: expenses.purpose,
      fundId: expenses.fundId,
      categoryId: expenses.categoryId,
      financialAccountId: expenses.financialAccountId,
      paymentMethod: expenses.paymentMethod,
      paymentReference: expenses.paymentReference,
      journalId: expenses.journalId,
      organisationalUnitId: expenses.organisationalUnitId,
    })
    .from(expenses)
    .where(
      and(
        eq(expenses.churchId, ctx.churchId),
        gte(expenses.expenseDate, from),
        lte(expenses.expenseDate, to),
        isNull(expenses.deletedAt),
      ),
    )
    .orderBy(asc(expenses.expenseDate))
    .limit(EXPORT_ROW_CAP);
}

export async function exportFinanceJournalRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  return db
    .select({
      journalId: journals.id,
      entryNumber: journals.entryNumber,
      journalDate: journals.journalDate,
      journalStatus: journals.status,
      journalMemo: journals.memo,
      lineId: journalLines.id,
      accountCode: accounts.code,
      accountName: accounts.name,
      accountType: accounts.accountType,
      fundId: journalLines.fundId,
      debitMinor: journalLines.debitMinor,
      creditMinor: journalLines.creditMinor,
      currency: journalLines.currency,
      lineMemo: journalLines.memo,
    })
    .from(journalLines)
    .innerJoin(journals, eq(journals.id, journalLines.journalId))
    .innerJoin(accounts, eq(accounts.id, journalLines.accountId))
    .where(
      and(
        eq(journals.churchId, ctx.churchId),
        gte(journals.journalDate, from),
        lte(journals.journalDate, to),
        isNull(journals.deletedAt),
        isNull(journalLines.deletedAt),
      ),
    )
    .orderBy(asc(journals.journalDate), asc(journals.entryNumber), asc(journalLines.id))
    .limit(EXPORT_ROW_CAP);
}

export async function exportFinancePledgeRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  return db
    .select({
      id: pledges.id,
      dueOn: pledges.dueOn,
      amountMinor: pledges.amountMinor,
      currency: pledges.currency,
      status: pledges.status,
      fundId: pledges.fundId,
      personId: pledges.personId,
      householdId: pledges.householdId,
      createdAt: pledges.createdAt,
    })
    .from(pledges)
    .where(
      and(
        eq(pledges.churchId, ctx.churchId),
        isNull(pledges.deletedAt),
        // Due date in range when set; otherwise created_at date.
        sql`coalesce(${pledges.dueOn}, (${pledges.createdAt})::date) >= ${from}`,
        sql`coalesce(${pledges.dueOn}, (${pledges.createdAt})::date) <= ${to}`,
      ),
    )
    .orderBy(asc(pledges.dueOn), desc(pledges.createdAt))
    .limit(EXPORT_ROW_CAP);
}

/**
 * Verified partnership payments in range.
 * Never includes person_id — identities stay in confidential UI only.
 */
export async function exportFinancePartnershipContributionRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  return db
    .select({
      id: partnershipContributions.id,
      partnershipId: partnershipContributions.partnershipId,
      organisationalUnitId: ministryPartnerships.organisationalUnitId,
      paidOn: partnershipContributions.paidOn,
      amountMinor: partnershipContributions.amountMinor,
      currency: partnershipContributions.currency,
      status: partnershipContributions.status,
      paymentMethod: partnershipContributions.paymentMethod,
      journalId: partnershipContributions.journalId,
      dueItemId: partnershipContributions.dueItemId,
      source: partnershipContributions.source,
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
        isNull(ministryPartnerships.deletedAt),
        eq(partnershipContributions.status, 'verified'),
        gte(partnershipContributions.paidOn, from),
        lte(partnershipContributions.paidOn, to),
      ),
    )
    .orderBy(asc(partnershipContributions.paidOn), desc(partnershipContributions.createdAt))
    .limit(EXPORT_ROW_CAP);
}

/** Member giving correction cases created in range (no private Sunday notes). */
export async function exportFinanceGivingQueryRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  return db
    .select({
      id: memberFinancialQueries.id,
      personId: memberFinancialQueries.personId,
      category: memberFinancialQueries.category,
      subjectType: memberFinancialQueries.subjectType,
      subjectId: memberFinancialQueries.subjectId,
      status: memberFinancialQueries.status,
      createdAt: memberFinancialQueries.createdAt,
      resolvedAt: memberFinancialQueries.resolvedAt,
    })
    .from(memberFinancialQueries)
    .where(
      and(
        eq(memberFinancialQueries.churchId, ctx.churchId),
        isNull(memberFinancialQueries.deletedAt),
        sql`(${memberFinancialQueries.createdAt})::date >= ${from}`,
        sql`(${memberFinancialQueries.createdAt})::date <= ${to}`,
      ),
    )
    .orderBy(desc(memberFinancialQueries.createdAt))
    .limit(EXPORT_ROW_CAP);
}

/** Posted trial balance lines for the period (same shape as R-FIN-01). */
export async function exportFinanceTrialBalanceRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  const result = await db.execute(sql`
    SELECT
      a.code AS "accountCode",
      a.name AS "accountName",
      a.account_type AS "accountType",
      jl.currency AS "currency",
      coalesce(sum(jl.debit_minor), 0)::bigint AS "debitMinor",
      coalesce(sum(jl.credit_minor), 0)::bigint AS "creditMinor"
    FROM journal_lines jl
    JOIN journals j ON j.id = jl.journal_id
    JOIN accounts a ON a.id = jl.account_id
    WHERE j.church_id = ${ctx.churchId}::uuid
      AND j.status = 'posted'
      AND j.deleted_at IS NULL
      AND jl.deleted_at IS NULL
      AND a.deleted_at IS NULL
      AND j.journal_date >= ${from}
      AND j.journal_date <= ${to}
    GROUP BY a.code, a.name, a.account_type, jl.currency
    ORDER BY a.code ASC
    LIMIT ${EXPORT_ROW_CAP}
  `);
  const rows = Array.isArray(result)
    ? (result as Record<string, unknown>[])
    : ((result as { rows?: Record<string, unknown>[] }).rows ?? []);
  return rows.map((r) => ({
    accountCode: String(r.accountCode ?? ''),
    accountName: String(r.accountName ?? ''),
    accountType: String(r.accountType ?? ''),
    currency: String(r.currency ?? 'TZS'),
    debitMinor: Number(r.debitMinor ?? 0),
    creditMinor: Number(r.creditMinor ?? 0),
  }));
}

export async function countExportPreview(
  db: Db,
  ctx: Ctx,
  kind: ExportKind,
  from?: string,
  to?: string,
) {
  if (kind === 'people') {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(memberships)
      .where(
        and(eq(memberships.churchId, ctx.churchId), isNull(memberships.deletedAt)),
      );
    return Number(row?.count ?? 0);
  }
  if (kind === 'attendance') {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(attendanceDayAggregates)
      .where(
        and(
          eq(attendanceDayAggregates.churchId, ctx.churchId),
          from ? gte(attendanceDayAggregates.serviceDate, from) : sql`true`,
          to ? lte(attendanceDayAggregates.serviceDate, to) : sql`true`,
          isNull(attendanceDayAggregates.deletedAt),
        ),
      );
    return Number(row?.count ?? 0);
  }
  if (kind === 'finance_expenses') {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(expenses)
      .where(
        and(
          eq(expenses.churchId, ctx.churchId),
          from ? gte(expenses.expenseDate, from) : sql`true`,
          to ? lte(expenses.expenseDate, to) : sql`true`,
          isNull(expenses.deletedAt),
        ),
      );
    return Number(row?.count ?? 0);
  }
  if (kind === 'finance_journals') {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(journalLines)
      .innerJoin(journals, eq(journals.id, journalLines.journalId))
      .where(
        and(
          eq(journals.churchId, ctx.churchId),
          from ? gte(journals.journalDate, from) : sql`true`,
          to ? lte(journals.journalDate, to) : sql`true`,
          isNull(journals.deletedAt),
          isNull(journalLines.deletedAt),
        ),
      );
    return Number(row?.count ?? 0);
  }
  if (kind === 'finance_pledges') {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(pledges)
      .where(
        and(
          eq(pledges.churchId, ctx.churchId),
          isNull(pledges.deletedAt),
          from
            ? sql`coalesce(${pledges.dueOn}, (${pledges.createdAt})::date) >= ${from}`
            : sql`true`,
          to
            ? sql`coalesce(${pledges.dueOn}, (${pledges.createdAt})::date) <= ${to}`
            : sql`true`,
        ),
      );
    return Number(row?.count ?? 0);
  }
  if (kind === 'finance_trial_balance') {
    if (!from || !to) return 0;
    return (await exportFinanceTrialBalanceRows(db, ctx, from, to)).length;
  }
  if (kind === 'finance_partnership_contributions') {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(partnershipContributions)
      .where(
        and(
          eq(partnershipContributions.churchId, ctx.churchId),
          eq(partnershipContributions.status, 'verified'),
          from ? gte(partnershipContributions.paidOn, from) : sql`true`,
          to ? lte(partnershipContributions.paidOn, to) : sql`true`,
          isNull(partnershipContributions.deletedAt),
        ),
      );
    return Number(row?.count ?? 0);
  }
  if (kind === 'finance_giving_queries') {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(memberFinancialQueries)
      .where(
        and(
          eq(memberFinancialQueries.churchId, ctx.churchId),
          isNull(memberFinancialQueries.deletedAt),
          from
            ? sql`(${memberFinancialQueries.createdAt})::date >= ${from}`
            : sql`true`,
          to
            ? sql`(${memberFinancialQueries.createdAt})::date <= ${to}`
            : sql`true`,
        ),
      );
    return Number(row?.count ?? 0);
  }
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(offerings)
    .where(
      and(
        eq(offerings.churchId, ctx.churchId),
        from ? gte(offerings.serviceDate, from) : sql`true`,
        to ? lte(offerings.serviceDate, to) : sql`true`,
        isNull(offerings.deletedAt),
      ),
    );
  return Number(row?.count ?? 0);
}
