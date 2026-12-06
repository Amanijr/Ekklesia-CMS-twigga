import { and, asc, desc, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import {
  accountReconciliationClears, accountReconciliations, accountTransfers, accounts,
  financeCategories, financialAccounts, financialYears, funds, journalLines, journals,
  approvalRequests, offerings, pledgeApplications, pledgeFollowUps, pledges,
  projectAssignments, projectCommitments, projectContributions, projectInterestRequests,
  projectMedia, projects, budgets,
} from './db-schema';
import type {
  CreateAccountBody, CreateAccountReconciliationBody, CreateAccountTransferBody,
  CreateFinanceCategoryBody, CreateFinancialAccountBody, CreateFinancialYearBody,
  CreateFundBody, CreateJournalBody, CreateOfferingBody, CreatePledgeApplicationBody,
  CreatePledgeBody, ListAccountReconciliationsQuery, ListAccountTransfersQuery,
  ListFinanceCategoriesQuery, ListFinancialAccountsQuery, ListJournalsQuery,
  CreateProjectAssignmentBody, CreateProjectBody, CreateProjectCommitmentBody,
  CreateProjectContributionBody, ExpressProjectInterestBody, ListOfferingsQuery,
  ListProjectsQuery, ListUnpaidPledgesQuery, UpdateAccountBody, UpdateFinanceCategoryBody,
  UpdateFinancialAccountBody, UpdateFundBody, UpdateProjectBody,
} from './schemas';

export async function listFunds(db: Db, ctx: Ctx) {
  return db.select().from(funds).where(and(eq(funds.churchId, ctx.churchId), isNull(funds.deletedAt))).orderBy(asc(funds.code));
}
export async function getFund(db: Db, ctx: Ctx, id: string) {
  const [row] = await db.select().from(funds).where(and(eq(funds.id, id), eq(funds.churchId, ctx.churchId), isNull(funds.deletedAt))).limit(1);
  return row ?? null;
}
export async function insertFund(db: Db, ctx: Ctx, body: CreateFundBody) {
  const id = newId();
  await db.insert(funds).values({ id, churchId: ctx.churchId, code: body.code, name: body.name, fundType: body.fundType ?? 'unrestricted', status: body.status ?? 'active', createdBy: ctx.actor.userAccountId, updatedBy: ctx.actor.userAccountId });
  return id;
}
export async function updateFund(db: Db, ctx: Ctx, id: string, body: UpdateFundBody) {
  await db
    .update(funds)
    .set({
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.fundType !== undefined ? { fundType: body.fundType } : {}),
      ...(body.status !== undefined ? { status: body.status } : {}),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(and(eq(funds.id, id), eq(funds.churchId, ctx.churchId), isNull(funds.deletedAt)));
}

export async function listAccounts(db: Db, ctx: Ctx) {
  return db.select().from(accounts).where(and(eq(accounts.churchId, ctx.churchId), isNull(accounts.deletedAt))).orderBy(asc(accounts.code));
}
export async function getAccount(db: Db, ctx: Ctx, id: string) {
  const [row] = await db.select().from(accounts).where(and(eq(accounts.id, id), eq(accounts.churchId, ctx.churchId), isNull(accounts.deletedAt))).limit(1);
  return row ?? null;
}
export async function insertAccount(db: Db, ctx: Ctx, body: CreateAccountBody) {
  const id = newId();
  await db.insert(accounts).values({ id, churchId: ctx.churchId, code: body.code, name: body.name, accountType: body.accountType, parentId: body.parentId, status: body.status ?? 'active', createdBy: ctx.actor.userAccountId, updatedBy: ctx.actor.userAccountId });
  return id;
}
export async function updateAccount(db: Db, ctx: Ctx, id: string, body: UpdateAccountBody) {
  await db
    .update(accounts)
    .set({
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.parentId !== undefined ? { parentId: body.parentId } : {}),
      ...(body.status !== undefined ? { status: body.status } : {}),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(and(eq(accounts.id, id), eq(accounts.churchId, ctx.churchId), isNull(accounts.deletedAt)));
}

export async function listFinancialAccounts(
  db: Db,
  ctx: Ctx,
  query: ListFinancialAccountsQuery = { limit: 100 },
) {
  const conditions = [eq(financialAccounts.churchId, ctx.churchId), isNull(financialAccounts.deletedAt)];
  if (query.status) conditions.push(eq(financialAccounts.status, query.status));
  if (query.kind) conditions.push(eq(financialAccounts.kind, query.kind));
  return db
    .select()
    .from(financialAccounts)
    .where(and(...conditions))
    .orderBy(asc(financialAccounts.code))
    .limit(query.limit);
}
export async function getFinancialAccount(db: Db, ctx: Ctx, id: string) {
  const [row] = await db
    .select()
    .from(financialAccounts)
    .where(
      and(
        eq(financialAccounts.id, id),
        eq(financialAccounts.churchId, ctx.churchId),
        isNull(financialAccounts.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}
export async function insertFinancialAccount(db: Db, ctx: Ctx, body: CreateFinancialAccountBody) {
  const id = newId();
  await db.insert(financialAccounts).values({
    id,
    churchId: ctx.churchId,
    code: body.code,
    name: body.name,
    kind: body.kind,
    ledgerAccountId: body.ledgerAccountId,
    currency: body.currency ?? 'TZS',
    status: body.status ?? 'active',
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}
export async function updateFinancialAccount(
  db: Db,
  ctx: Ctx,
  id: string,
  body: UpdateFinancialAccountBody,
) {
  await db
    .update(financialAccounts)
    .set({
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.kind !== undefined ? { kind: body.kind } : {}),
      ...(body.ledgerAccountId !== undefined ? { ledgerAccountId: body.ledgerAccountId } : {}),
      ...(body.currency !== undefined ? { currency: body.currency } : {}),
      ...(body.status !== undefined ? { status: body.status } : {}),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(financialAccounts.id, id),
        eq(financialAccounts.churchId, ctx.churchId),
        isNull(financialAccounts.deletedAt),
      ),
    );
}

export async function listFinanceCategories(
  db: Db,
  ctx: Ctx,
  query: ListFinanceCategoriesQuery = { limit: 100 },
) {
  const conditions = [eq(financeCategories.churchId, ctx.churchId), isNull(financeCategories.deletedAt)];
  if (query.kind) conditions.push(eq(financeCategories.kind, query.kind));
  if (query.status) conditions.push(eq(financeCategories.status, query.status));
  return db
    .select()
    .from(financeCategories)
    .where(and(...conditions))
    .orderBy(asc(financeCategories.kind), asc(financeCategories.code))
    .limit(query.limit);
}
export async function getFinanceCategory(db: Db, ctx: Ctx, id: string) {
  const [row] = await db
    .select()
    .from(financeCategories)
    .where(
      and(
        eq(financeCategories.id, id),
        eq(financeCategories.churchId, ctx.churchId),
        isNull(financeCategories.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function getFinanceCategoryByCode(
  db: Db,
  ctx: Ctx,
  kind: 'income' | 'expense',
  code: string,
) {
  const [row] = await db
    .select()
    .from(financeCategories)
    .where(
      and(
        eq(financeCategories.churchId, ctx.churchId),
        eq(financeCategories.kind, kind),
        eq(financeCategories.code, code),
        isNull(financeCategories.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}
export async function insertFinanceCategory(db: Db, ctx: Ctx, body: CreateFinanceCategoryBody) {
  const id = newId();
  await db.insert(financeCategories).values({
    id,
    churchId: ctx.churchId,
    kind: body.kind,
    code: body.code,
    name: body.name,
    defaultAccountId: body.defaultAccountId,
    defaultFundId: body.defaultFundId,
    status: body.status ?? 'active',
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}
export async function updateFinanceCategory(
  db: Db,
  ctx: Ctx,
  id: string,
  body: UpdateFinanceCategoryBody,
) {
  await db
    .update(financeCategories)
    .set({
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.defaultAccountId !== undefined ? { defaultAccountId: body.defaultAccountId } : {}),
      ...(body.defaultFundId !== undefined ? { defaultFundId: body.defaultFundId } : {}),
      ...(body.status !== undefined ? { status: body.status } : {}),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(financeCategories.id, id),
        eq(financeCategories.churchId, ctx.churchId),
        isNull(financeCategories.deletedAt),
      ),
    );
}

/** Posted GL net (debit − credit) per account for asset cashbook balances. */
export async function accountBalancesFromPosted(
  db: Db,
  ctx: Ctx,
  accountIds: string[],
  from?: string,
  to?: string,
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (accountIds.length === 0) return map;
  const dateFilter =
    from && to
      ? sql`AND j.journal_date >= ${from} AND j.journal_date <= ${to}`
      : from
        ? sql`AND j.journal_date >= ${from}`
        : to
          ? sql`AND j.journal_date <= ${to}`
          : sql``;
  const result = await db.execute(sql`
    SELECT jl.account_id AS "accountId",
           coalesce(sum(jl.debit_minor), 0)::bigint - coalesce(sum(jl.credit_minor), 0)::bigint AS "netMinor"
    FROM journal_lines jl
    JOIN journals j ON j.id = jl.journal_id
    WHERE j.church_id = ${ctx.churchId}::uuid
      AND j.status = 'posted'
      AND j.deleted_at IS NULL
      AND jl.deleted_at IS NULL
      AND jl.account_id IN (${sql.join(accountIds.map((id) => sql`${id}::uuid`), sql`, `)})
      ${dateFilter}
    GROUP BY jl.account_id
  `);
  for (const r of rowsOf(result)) {
    map.set(String(r.accountId), Number(r.netMinor ?? 0));
  }
  return map;
}

/** Period income (credit − debit on income) and expense (debit − credit on expense) from posted journals. */
export async function postedIncomeExpense(
  db: Db,
  ctx: Ctx,
  from?: string,
  to?: string,
): Promise<{ incomeMinor: number; expenseMinor: number; currency: string }> {
  const dateFilter =
    from && to
      ? sql`AND j.journal_date >= ${from} AND j.journal_date <= ${to}`
      : from
        ? sql`AND j.journal_date >= ${from}`
        : to
          ? sql`AND j.journal_date <= ${to}`
          : sql``;
  const result = await db.execute(sql`
    SELECT a.account_type AS "accountType",
           jl.currency,
           coalesce(sum(jl.debit_minor), 0)::bigint AS "debitMinor",
           coalesce(sum(jl.credit_minor), 0)::bigint AS "creditMinor"
    FROM journal_lines jl
    JOIN journals j ON j.id = jl.journal_id
    JOIN accounts a ON a.id = jl.account_id
    WHERE j.church_id = ${ctx.churchId}::uuid
      AND j.status = 'posted'
      AND j.deleted_at IS NULL
      AND jl.deleted_at IS NULL
      AND a.account_type IN ('income', 'expense')
      ${dateFilter}
    GROUP BY a.account_type, jl.currency
  `);
  let incomeMinor = 0;
  let expenseMinor = 0;
  let currency = 'TZS';
  for (const r of rowsOf(result)) {
    currency = String(r.currency ?? 'TZS');
    const debit = Number(r.debitMinor ?? 0);
    const credit = Number(r.creditMinor ?? 0);
    if (String(r.accountType) === 'income') incomeMinor += credit - debit;
    if (String(r.accountType) === 'expense') expenseMinor += debit - credit;
  }
  return { incomeMinor, expenseMinor, currency };
}

function rowsOf(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) return result as Record<string, unknown>[];
  return ((result as { rows?: Record<string, unknown>[] }).rows ?? []);
}

export async function listFinancialYears(db: Db, ctx: Ctx) {
  return db.select().from(financialYears).where(and(eq(financialYears.churchId, ctx.churchId), isNull(financialYears.deletedAt))).orderBy(desc(financialYears.startsOn));
}
export async function getFinancialYear(db: Db, ctx: Ctx, id: string) {
  const [row] = await db.select().from(financialYears).where(and(eq(financialYears.id, id), eq(financialYears.churchId, ctx.churchId), isNull(financialYears.deletedAt))).limit(1);
  return row ?? null;
}
export async function insertFinancialYear(db: Db, ctx: Ctx, body: CreateFinancialYearBody) {
  const id = newId();
  await db.insert(financialYears).values({ id, churchId: ctx.churchId, label: body.label, startsOn: body.startsOn, endsOn: body.endsOn, status: body.status ?? 'open', createdBy: ctx.actor.userAccountId, updatedBy: ctx.actor.userAccountId });
  return id;
}
export async function findOpenFinancialYearCovering(db: Db, ctx: Ctx, onDate: string) {
  const [row] = await db
    .select()
    .from(financialYears)
    .where(
      and(
        eq(financialYears.churchId, ctx.churchId),
        eq(financialYears.status, 'open'),
        lte(financialYears.startsOn, onDate),
        gte(financialYears.endsOn, onDate),
        isNull(financialYears.deletedAt),
      ),
    )
    .orderBy(desc(financialYears.startsOn))
    .limit(1);
  return row ?? null;
}

export async function listOfferings(db: Db, ctx: Ctx, query: ListOfferingsQuery) {
  const conditions = [eq(offerings.churchId, ctx.churchId), isNull(offerings.deletedAt)];
  if (query.serviceDate) conditions.push(eq(offerings.serviceDate, query.serviceDate));
  if (query.status) conditions.push(eq(offerings.status, query.status));
  return db.select().from(offerings).where(and(...conditions)).orderBy(desc(offerings.serviceDate)).limit(query.limit);
}
export async function getOffering(db: Db, ctx: Ctx, id: string) {
  const [row] = await db.select().from(offerings).where(and(eq(offerings.id, id), eq(offerings.churchId, ctx.churchId), isNull(offerings.deletedAt))).limit(1);
  return row ?? null;
}
export async function insertOffering(
  db: Db,
  ctx: Ctx,
  body: CreateOfferingBody & {
    incomeAccountId?: string;
    depositAccountId?: string;
    fundId?: string;
  },
) {
  const id = newId();
  await db.insert(offerings).values({
    id,
    churchId: ctx.churchId,
    serviceDate: body.serviceDate,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    fundId: body.fundId,
    incomeAccountId: body.incomeAccountId,
    depositAccountId: body.depositAccountId,
    categoryId: body.categoryId,
    financialAccountId: body.financialAccountId,
    paymentMethod: body.paymentMethod,
    reference: body.reference,
    personId: body.personId,
    note: body.note,
    attachmentMediaId: body.attachmentMediaId,
    status: 'recorded',
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function updateOffering(
  db: Db,
  ctx: Ctx,
  offeringId: string,
  patch: {
    serviceDate?: string;
    amountMinor?: number;
    currency?: string;
    fundId?: string | null;
    incomeAccountId?: string | null;
    depositAccountId?: string | null;
    categoryId?: string | null;
    financialAccountId?: string | null;
    paymentMethod?: string | null;
    reference?: string | null;
    note?: string | null;
    attachmentMediaId?: string | null;
    resubmit?: boolean;
  },
) {
  const now = new Date();
  await db
    .update(offerings)
    .set({
      ...(patch.serviceDate !== undefined ? { serviceDate: patch.serviceDate } : {}),
      ...(patch.amountMinor !== undefined ? { amountMinor: patch.amountMinor } : {}),
      ...(patch.currency !== undefined ? { currency: patch.currency } : {}),
      ...(patch.fundId !== undefined ? { fundId: patch.fundId } : {}),
      ...(patch.incomeAccountId !== undefined
        ? { incomeAccountId: patch.incomeAccountId }
        : {}),
      ...(patch.depositAccountId !== undefined
        ? { depositAccountId: patch.depositAccountId }
        : {}),
      ...(patch.categoryId !== undefined ? { categoryId: patch.categoryId } : {}),
      ...(patch.financialAccountId !== undefined
        ? { financialAccountId: patch.financialAccountId }
        : {}),
      ...(patch.paymentMethod !== undefined
        ? { paymentMethod: patch.paymentMethod }
        : {}),
      ...(patch.reference !== undefined ? { reference: patch.reference } : {}),
      ...(patch.note !== undefined ? { note: patch.note } : {}),
      ...(patch.attachmentMediaId !== undefined
        ? { attachmentMediaId: patch.attachmentMediaId }
        : {}),
      ...(patch.resubmit
        ? {
            status: 'recorded',
            rejectedAt: null,
            rejectedBy: null,
            rejectionReason: null,
          }
        : {}),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: now,
    })
    .where(and(eq(offerings.id, offeringId), eq(offerings.churchId, ctx.churchId)));
}

export async function markOfferingVerified(
  db: Db,
  ctx: Ctx,
  offeringId: string,
  note?: string,
) {
  const now = new Date();
  await db
    .update(offerings)
    .set({
      status: 'verified',
      verifiedAt: now,
      verifiedBy: ctx.actor.userAccountId,
      verificationNote: note ?? null,
      rejectedAt: null,
      rejectedBy: null,
      rejectionReason: null,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: now,
    })
    .where(and(eq(offerings.id, offeringId), eq(offerings.churchId, ctx.churchId)));
}

export async function markOfferingRejected(
  db: Db,
  ctx: Ctx,
  offeringId: string,
  reason: string | undefined,
) {
  const now = new Date();
  await db
    .update(offerings)
    .set({
      status: 'rejected',
      rejectedAt: now,
      rejectedBy: ctx.actor.userAccountId,
      rejectionReason: reason ?? null,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: now,
    })
    .where(and(eq(offerings.id, offeringId), eq(offerings.churchId, ctx.churchId)));
}

export async function linkOfferingJournal(
  db: Db,
  ctx: Ctx,
  offeringId: string,
  journalId: string,
) {
  await db
    .update(offerings)
    .set({
      journalId,
      status: 'posted',
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(and(eq(offerings.id, offeringId), eq(offerings.churchId, ctx.churchId)));
}

export async function offeringDailySummary(
  db: Db,
  ctx: Ctx,
  serviceDate: string,
) {
  return db
    .select({
      categoryId: offerings.categoryId,
      status: offerings.status,
      currency: offerings.currency,
      count: sql<number>`count(*)::int`,
      amountMinor: sql<number>`coalesce(sum(${offerings.amountMinor}), 0)::int`,
    })
    .from(offerings)
    .where(
      and(
        eq(offerings.churchId, ctx.churchId),
        isNull(offerings.deletedAt),
        eq(offerings.serviceDate, serviceDate),
      ),
    )
    .groupBy(offerings.categoryId, offerings.status, offerings.currency);
}

export async function listMyAttributedOfferings(
  db: Db,
  ctx: Ctx,
  personId: string,
  limit: number,
) {
  return db
    .select({
      offering: offerings,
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
      ),
    )
    .orderBy(desc(offerings.serviceDate), desc(offerings.createdAt))
    .limit(limit);
}

export async function listPledges(db: Db, ctx: Ctx) {
  return db.select().from(pledges).where(and(eq(pledges.churchId, ctx.churchId), isNull(pledges.deletedAt))).orderBy(desc(pledges.createdAt)).limit(100);
}
export async function getPledge(db: Db, ctx: Ctx, id: string) {
  const [row] = await db.select().from(pledges).where(and(eq(pledges.id, id), eq(pledges.churchId, ctx.churchId), isNull(pledges.deletedAt))).limit(1);
  return row ?? null;
}
export async function insertPledge(db: Db, ctx: Ctx, body: CreatePledgeBody) {
  const id = newId();
  await db.insert(pledges).values({ id, churchId: ctx.churchId, amountMinor: body.amountMinor, currency: body.currency ?? 'TZS', personId: body.personId, householdId: body.householdId, fundId: body.fundId, dueOn: body.dueOn, status: 'open', createdBy: ctx.actor.userAccountId, updatedBy: ctx.actor.userAccountId });
  return id;
}
export async function insertPledgeFollowUp(db: Db, ctx: Ctx, pledgeId: string, note: string) {
  const id = newId();
  await db.insert(pledgeFollowUps).values({ id, pledgeId, userId: ctx.actor.userAccountId, note });
  return id;
}

export async function insertPledgeApplication(
  db: Db,
  ctx: Ctx,
  pledgeId: string,
  body: CreatePledgeApplicationBody,
) {
  const id = newId();
  await db.insert(pledgeApplications).values({
    id,
    pledgeId,
    journalId: body.journalId,
    amountMinor: body.amountMinor,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function getPledgeApplication(db: Db, id: string) {
  const [row] = await db
    .select()
    .from(pledgeApplications)
    .where(and(eq(pledgeApplications.id, id), isNull(pledgeApplications.deletedAt)))
    .limit(1);
  return row ?? null;
}

export async function sumPledgeApplications(db: Db, pledgeId: string) {
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(${pledgeApplications.amountMinor}),0)::bigint`,
    })
    .from(pledgeApplications)
    .where(
      and(eq(pledgeApplications.pledgeId, pledgeId), isNull(pledgeApplications.deletedAt)),
    );
  return Number(row?.total ?? 0);
}

export async function updatePledgeStatus(
  db: Db,
  ctx: Ctx,
  pledgeId: string,
  status: string,
) {
  await db
    .update(pledges)
    .set({
      status,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(and(eq(pledges.id, pledgeId), eq(pledges.churchId, ctx.churchId)));
}

export async function listUnpaidPledges(
  db: Db,
  ctx: Ctx,
  query: ListUnpaidPledgesQuery & { personId?: string },
) {
  const asOf = query.asOf ?? new Date().toISOString().slice(0, 10);
  const conditions = [
    eq(pledges.churchId, ctx.churchId),
    isNull(pledges.deletedAt),
    sql`${pledges.status} in ('open', 'partial')`,
    sql`${pledges.dueOn} is not null`,
    lte(pledges.dueOn, asOf),
  ];
  if (query.personId) {
    conditions.push(eq(pledges.personId, query.personId));
  }
  return db
    .select()
    .from(pledges)
    .where(and(...conditions))
    .orderBy(asc(pledges.dueOn))
    .limit(query.limit);
}

export async function getJournal(db: Db, ctx: Ctx, id: string) {
  const [row] = await db.select().from(journals).where(and(eq(journals.id, id), eq(journals.churchId, ctx.churchId), isNull(journals.deletedAt))).limit(1);
  return row ?? null;
}
export async function listJournals(db: Db, ctx: Ctx, query: ListJournalsQuery) {
  const conditions = [eq(journals.churchId, ctx.churchId), isNull(journals.deletedAt)];
  if (query.status) conditions.push(eq(journals.status, query.status));
  if (query.financialYearId) conditions.push(eq(journals.financialYearId, query.financialYearId));
  return db
    .select()
    .from(journals)
    .where(and(...conditions))
    .orderBy(desc(journals.journalDate), desc(journals.createdAt))
    .limit(query.limit);
}
/** Lines for many journals in one query (list views). */
export async function listJournalLinesFor(db: Db, journalIds: string[]) {
  if (journalIds.length === 0) return [];
  return db
    .select()
    .from(journalLines)
    .where(and(inArray(journalLines.journalId, journalIds), isNull(journalLines.deletedAt)));
}
export async function listJournalLines(db: Db, journalId: string) {
  return db.select().from(journalLines).where(and(eq(journalLines.journalId, journalId), isNull(journalLines.deletedAt)));
}
export async function insertJournal(db: Db, ctx: Ctx, body: CreateJournalBody) {
  const id = newId();
  await db.insert(journals).values({ id, churchId: ctx.churchId, financialYearId: body.financialYearId, entryNumber: body.entryNumber, journalDate: body.journalDate, memo: body.memo, paymentMethod: body.paymentMethod, status: 'draft', createdBy: ctx.actor.userAccountId, updatedBy: ctx.actor.userAccountId });
  for (const line of body.lines) {
    await db.insert(journalLines).values({ id: newId(), journalId: id, accountId: line.accountId, fundId: line.fundId, debitMinor: line.debitMinor, creditMinor: line.creditMinor, currency: line.currency ?? 'TZS', memo: line.memo, createdBy: ctx.actor.userAccountId, updatedBy: ctx.actor.userAccountId });
  }
  return id;
}
export async function markJournalPosted(db: Db, ctx: Ctx, id: string) {
  await db.update(journals).set({ status: 'posted', postedAt: new Date(), updatedBy: ctx.actor.userAccountId, updatedAt: new Date() }).where(and(eq(journals.id, id), eq(journals.churchId, ctx.churchId)));
}

export async function markJournalReversed(db: Db, ctx: Ctx, id: string) {
  await db
    .update(journals)
    .set({
      status: 'reversed',
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(and(eq(journals.id, id), eq(journals.churchId, ctx.churchId)));
}

export async function findReversalForJournal(db: Db, ctx: Ctx, originalId: string) {
  const [row] = await db
    .select()
    .from(journals)
    .where(
      and(
        eq(journals.churchId, ctx.churchId),
        eq(journals.reversesEntryId, originalId),
        isNull(journals.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function insertReversingJournal(
  db: Db,
  ctx: Ctx,
  input: {
    financialYearId: string;
    entryNumber: string;
    journalDate: string;
    memo?: string;
    paymentMethod?: string | null;
    reversesEntryId: string;
    lines: Array<{
      accountId: string;
      fundId?: string | null;
      debitMinor: number;
      creditMinor: number;
      currency: string;
      memo?: string | null;
    }>;
  },
) {
  const id = newId();
  await db.insert(journals).values({
    id,
    churchId: ctx.churchId,
    financialYearId: input.financialYearId,
    entryNumber: input.entryNumber,
    journalDate: input.journalDate,
    memo: input.memo,
    paymentMethod: input.paymentMethod ?? undefined,
    reversesEntryId: input.reversesEntryId,
    status: 'posted',
    postedAt: new Date(),
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  for (const line of input.lines) {
    await db.insert(journalLines).values({
      id: newId(),
      journalId: id,
      accountId: line.accountId,
      fundId: line.fundId ?? undefined,
      debitMinor: line.debitMinor,
      creditMinor: line.creditMinor,
      currency: line.currency,
      memo: line.memo ?? undefined,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  }
  return id;
}

export async function countDraftJournalsForYear(db: Db, ctx: Ctx, financialYearId: string) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(journals)
    .where(
      and(
        eq(journals.churchId, ctx.churchId),
        eq(journals.financialYearId, financialYearId),
        eq(journals.status, 'draft'),
        isNull(journals.deletedAt),
      ),
    );
  return Number(row?.n ?? 0);
}

export async function closeFinancialYear(db: Db, ctx: Ctx, id: string) {
  await db
    .update(financialYears)
    .set({
      status: 'closed',
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(financialYears.id, id),
        eq(financialYears.churchId, ctx.churchId),
        isNull(financialYears.deletedAt),
      ),
    );
}

export async function getBudget(db: Db, ctx: Ctx, id: string) {
  const [row] = await db
    .select()
    .from(budgets)
    .where(and(eq(budgets.id, id), eq(budgets.churchId, ctx.churchId), isNull(budgets.deletedAt)))
    .limit(1);
  return row ?? null;
}

function defaultProjectCode(id: string): string {
  return `PRJ-${id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

export async function insertProject(db: Db, ctx: Ctx, body: CreateProjectBody) {
  const id = newId();
  await db.insert(projects).values({
    id,
    churchId: ctx.churchId,
    code: body.code ?? defaultProjectCode(id),
    name: body.name,
    description: body.description,
    purpose: body.purpose,
    contributionPolicy: body.contributionPolicy ?? 'voluntary',
    organisationalUnitId: body.organisationalUnitId,
    fundId: body.fundId,
    budgetId: body.budgetId,
    ownerPersonId: body.ownerPersonId,
    targetAmountMinor: body.targetAmountMinor,
    currency: body.currency ?? 'TZS',
    status: body.status ?? 'active',
    startsOn: body.startsOn,
    endsOn: body.endsOn,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function listProjectMedia(db: Db, projectId: string) {
  return db
    .select()
    .from(projectMedia)
    .where(
      and(eq(projectMedia.projectId, projectId), isNull(projectMedia.deletedAt)),
    )
    .orderBy(asc(projectMedia.sortOrder), asc(projectMedia.createdAt));
}

export async function listProjectMediaForProjects(
  db: Db,
  projectIds: string[],
) {
  if (projectIds.length === 0) return [];
  return db
    .select()
    .from(projectMedia)
    .where(
      and(
        inArray(projectMedia.projectId, projectIds),
        isNull(projectMedia.deletedAt),
      ),
    )
    .orderBy(asc(projectMedia.sortOrder), asc(projectMedia.createdAt));
}

/** Replace the full gallery for a project (soft-delete then insert). */
export async function replaceProjectMedia(
  db: Db,
  ctx: Ctx,
  projectId: string,
  mediaIds: string[],
) {
  const now = new Date();
  await db
    .update(projectMedia)
    .set({
      deletedAt: now,
      updatedAt: now,
      updatedBy: ctx.actor.userAccountId,
    })
    .where(
      and(eq(projectMedia.projectId, projectId), isNull(projectMedia.deletedAt)),
    );

  for (const [index, mediaAssetId] of mediaIds.entries()) {
    await db.insert(projectMedia).values({
      id: newId(),
      projectId,
      mediaAssetId,
      sortOrder: index,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  }
}

export async function updateProject(
  db: Db,
  ctx: Ctx,
  id: string,
  body: UpdateProjectBody,
) {
  await db
    .update(projects)
    .set({
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.code !== undefined ? { code: body.code } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
      ...(body.purpose !== undefined ? { purpose: body.purpose } : {}),
      ...(body.contributionPolicy !== undefined
        ? { contributionPolicy: body.contributionPolicy }
        : {}),
      ...(body.organisationalUnitId !== undefined
        ? { organisationalUnitId: body.organisationalUnitId }
        : {}),
      ...(body.fundId !== undefined ? { fundId: body.fundId } : {}),
      ...(body.budgetId !== undefined ? { budgetId: body.budgetId } : {}),
      ...(body.ownerPersonId !== undefined ? { ownerPersonId: body.ownerPersonId } : {}),
      ...(body.targetAmountMinor !== undefined
        ? { targetAmountMinor: body.targetAmountMinor }
        : {}),
      ...(body.currency !== undefined ? { currency: body.currency } : {}),
      ...(body.status !== undefined ? { status: body.status } : {}),
      ...(body.startsOn !== undefined ? { startsOn: body.startsOn } : {}),
      ...(body.endsOn !== undefined ? { endsOn: body.endsOn } : {}),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(projects.id, id),
        eq(projects.churchId, ctx.churchId),
        isNull(projects.deletedAt),
      ),
    );
}

export async function setProjectLifecycleStatus(
  db: Db,
  ctx: Ctx,
  id: string,
  status: string,
  extras?: {
    publishedAt?: Date | null;
    closedAt?: Date | null;
    closedByUserId?: string | null;
    dispositionToFundId?: string | null;
    dispositionNote?: string | null;
    dispositionJournalId?: string | null;
    accountabilityReport?: string | null;
  },
) {
  await db
    .update(projects)
    .set({
      status,
      ...(extras?.publishedAt !== undefined ? { publishedAt: extras.publishedAt } : {}),
      ...(extras?.closedAt !== undefined ? { closedAt: extras.closedAt } : {}),
      ...(extras?.closedByUserId !== undefined
        ? { closedByUserId: extras.closedByUserId }
        : {}),
      ...(extras?.dispositionToFundId !== undefined
        ? { dispositionToFundId: extras.dispositionToFundId }
        : {}),
      ...(extras?.dispositionNote !== undefined
        ? { dispositionNote: extras.dispositionNote }
        : {}),
      ...(extras?.dispositionJournalId !== undefined
        ? { dispositionJournalId: extras.dispositionJournalId }
        : {}),
      ...(extras?.accountabilityReport !== undefined
        ? { accountabilityReport: extras.accountabilityReport }
        : {}),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(projects.id, id),
        eq(projects.churchId, ctx.churchId),
        isNull(projects.deletedAt),
      ),
    );
}

export async function findPendingProjectApproval(
  db: Db,
  ctx: Ctx,
  projectId: string,
) {
  const [row] = await db
    .select()
    .from(approvalRequests)
    .where(
      and(
        eq(approvalRequests.churchId, ctx.churchId),
        eq(approvalRequests.subjectType, 'project'),
        eq(approvalRequests.subjectId, projectId),
        eq(approvalRequests.status, 'pending'),
        isNull(approvalRequests.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function getProject(db: Db, ctx: Ctx, id: string) {
  const [row] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.churchId, ctx.churchId), isNull(projects.deletedAt)))
    .limit(1);
  return row ?? null;
}

export async function listProjects(db: Db, ctx: Ctx, query: ListProjectsQuery) {
  const conditions = [eq(projects.churchId, ctx.churchId), isNull(projects.deletedAt)];
  if (query.status) conditions.push(eq(projects.status, query.status));
  return db
    .select()
    .from(projects)
    .where(and(...conditions))
    .orderBy(desc(projects.createdAt))
    .limit(query.limit);
}

export async function listProjectAssignments(db: Db, projectId: string) {
  return db
    .select()
    .from(projectAssignments)
    .where(and(eq(projectAssignments.projectId, projectId), isNull(projectAssignments.deletedAt)))
    .orderBy(asc(projectAssignments.createdAt));
}

export async function listProjectContributions(db: Db, projectId: string) {
  return db
    .select()
    .from(projectContributions)
    .where(and(eq(projectContributions.projectId, projectId), isNull(projectContributions.deletedAt)))
    .orderBy(desc(projectContributions.contributedOn));
}

export async function sumProjectContributionsByStatus(
  db: Db,
  projectId: string,
  status: 'pending' | 'posted' | 'rejected',
) {
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(${projectContributions.amountMinor}),0)::bigint`,
    })
    .from(projectContributions)
    .where(
      and(
        eq(projectContributions.projectId, projectId),
        eq(projectContributions.status, status),
        isNull(projectContributions.deletedAt),
      ),
    );
  return Number(row?.total ?? 0);
}

/** @deprecated Use sumProjectContributionsByStatus(..., 'posted') for income totals. */
export async function sumProjectContributions(db: Db, projectId: string) {
  return sumProjectContributionsByStatus(db, projectId, 'posted');
}

export async function sumProjectCommitments(db: Db, projectId: string) {
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(${projectCommitments.amountMinor}),0)::bigint`,
    })
    .from(projectCommitments)
    .where(
      and(
        eq(projectCommitments.projectId, projectId),
        sql`${projectCommitments.status} <> 'cancelled'`,
        isNull(projectCommitments.deletedAt),
      ),
    );
  return Number(row?.total ?? 0);
}

export async function listProjectCommitments(db: Db, projectId: string) {
  return db
    .select()
    .from(projectCommitments)
    .where(
      and(
        eq(projectCommitments.projectId, projectId),
        isNull(projectCommitments.deletedAt),
      ),
    )
    .orderBy(desc(projectCommitments.createdAt));
}

export async function getProjectCommitment(db: Db, id: string) {
  const [row] = await db
    .select()
    .from(projectCommitments)
    .where(and(eq(projectCommitments.id, id), isNull(projectCommitments.deletedAt)))
    .limit(1);
  return row ?? null;
}

export async function insertProjectCommitment(
  db: Db,
  ctx: Ctx,
  projectId: string,
  body: CreateProjectCommitmentBody & { personId: string },
) {
  const id = newId();
  await db.insert(projectCommitments).values({
    id,
    projectId,
    personId: body.personId,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    status: 'open',
    dueOn: body.dueOn,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function setProjectCommitmentStatus(
  db: Db,
  ctx: Ctx,
  id: string,
  status: string,
) {
  await db
    .update(projectCommitments)
    .set({
      status,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(and(eq(projectCommitments.id, id), isNull(projectCommitments.deletedAt)));
}

export async function sumPostedAgainstCommitment(db: Db, commitmentId: string) {
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(${projectContributions.amountMinor}),0)::bigint`,
    })
    .from(projectContributions)
    .where(
      and(
        eq(projectContributions.commitmentId, commitmentId),
        eq(projectContributions.status, 'posted'),
        isNull(projectContributions.deletedAt),
      ),
    );
  return Number(row?.total ?? 0);
}

export async function findAllocatableCommitment(
  db: Db,
  projectId: string,
  personId: string,
) {
  const [row] = await db
    .select()
    .from(projectCommitments)
    .where(
      and(
        eq(projectCommitments.projectId, projectId),
        eq(projectCommitments.personId, personId),
        inArray(projectCommitments.status, ['open', 'partial']),
        isNull(projectCommitments.deletedAt),
      ),
    )
    .orderBy(asc(projectCommitments.createdAt))
    .limit(1);
  return row ?? null;
}

export async function insertProjectAssignment(
  db: Db,
  ctx: Ctx,
  projectId: string,
  body: CreateProjectAssignmentBody,
) {
  const id = newId();
  await db.insert(projectAssignments).values({
    id,
    projectId,
    personId: body.personId,
    role: body.role,
    status: body.status ?? 'active',
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function getProjectAssignment(db: Db, id: string) {
  const [row] = await db
    .select()
    .from(projectAssignments)
    .where(and(eq(projectAssignments.id, id), isNull(projectAssignments.deletedAt)))
    .limit(1);
  return row ?? null;
}

export async function insertProjectContribution(
  db: Db,
  ctx: Ctx,
  projectId: string,
  body: CreateProjectContributionBody,
) {
  const id = newId();
  await db.insert(projectContributions).values({
    id,
    projectId,
    personId: body.personId,
    commitmentId: body.commitmentId,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    contributedOn: body.contributedOn,
    status: 'pending',
    paymentReference: body.paymentReference,
    paymentMethod: body.paymentMethod,
    recordedByUserId: ctx.actor.userAccountId,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function getProjectContribution(db: Db, id: string) {
  const [row] = await db
    .select()
    .from(projectContributions)
    .where(and(eq(projectContributions.id, id), isNull(projectContributions.deletedAt)))
    .limit(1);
  return row ?? null;
}

export async function getProjectContributionInChurch(
  db: Db,
  ctx: Ctx,
  id: string,
) {
  const [row] = await db
    .select({
      contribution: projectContributions,
      churchId: projects.churchId,
    })
    .from(projectContributions)
    .innerJoin(projects, eq(projects.id, projectContributions.projectId))
    .where(
      and(
        eq(projectContributions.id, id),
        eq(projects.churchId, ctx.churchId),
        isNull(projectContributions.deletedAt),
      ),
    )
    .limit(1);
  return row?.contribution ?? null;
}

export async function markProjectContributionPosted(
  db: Db,
  ctx: Ctx,
  id: string,
  journalId: string,
  commitmentId: string | null,
) {
  await db
    .update(projectContributions)
    .set({
      status: 'posted',
      journalId,
      commitmentId: commitmentId ?? undefined,
      verifiedByUserId: ctx.actor.userAccountId,
      verifiedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(and(eq(projectContributions.id, id), isNull(projectContributions.deletedAt)));
}

export async function markProjectContributionRejected(
  db: Db,
  ctx: Ctx,
  id: string,
  reason: string,
) {
  await db
    .update(projectContributions)
    .set({
      status: 'rejected',
      rejectedReason: reason,
      verifiedByUserId: ctx.actor.userAccountId,
      verifiedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(and(eq(projectContributions.id, id), isNull(projectContributions.deletedAt)));
}

export async function linkProjectContributionCommitment(
  db: Db,
  ctx: Ctx,
  id: string,
  commitmentId: string,
) {
  await db
    .update(projectContributions)
    .set({
      commitmentId,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(and(eq(projectContributions.id, id), isNull(projectContributions.deletedAt)));
}

export async function insertProjectInterest(
  db: Db,
  ctx: Ctx,
  projectId: string,
  personId: string,
  body: ExpressProjectInterestBody,
) {
  const id = newId();
  await db.insert(projectInterestRequests).values({
    id,
    projectId,
    personId,
    note: body.note,
    status: 'pending',
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function getProjectInterest(db: Db, ctx: Ctx, id: string) {
  const [row] = await db
    .select({
      id: projectInterestRequests.id,
      projectId: projectInterestRequests.projectId,
      personId: projectInterestRequests.personId,
      note: projectInterestRequests.note,
      status: projectInterestRequests.status,
      decidedByUserId: projectInterestRequests.decidedByUserId,
      decidedAt: projectInterestRequests.decidedAt,
      decisionNote: projectInterestRequests.decisionNote,
      resultingAssignmentId: projectInterestRequests.resultingAssignmentId,
      createdAt: projectInterestRequests.createdAt,
      churchId: projects.churchId,
    })
    .from(projectInterestRequests)
    .innerJoin(projects, eq(projects.id, projectInterestRequests.projectId))
    .where(
      and(
        eq(projectInterestRequests.id, id),
        eq(projects.churchId, ctx.churchId),
        isNull(projectInterestRequests.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function listProjectInterests(db: Db, projectId: string, status = 'pending') {
  return db
    .select()
    .from(projectInterestRequests)
    .where(
      and(
        eq(projectInterestRequests.projectId, projectId),
        eq(projectInterestRequests.status, status),
        isNull(projectInterestRequests.deletedAt),
      ),
    )
    .orderBy(desc(projectInterestRequests.createdAt));
}

export async function findPendingProjectInterest(
  db: Db,
  projectId: string,
  personId: string,
) {
  const [row] = await db
    .select()
    .from(projectInterestRequests)
    .where(
      and(
        eq(projectInterestRequests.projectId, projectId),
        eq(projectInterestRequests.personId, personId),
        eq(projectInterestRequests.status, 'pending'),
        isNull(projectInterestRequests.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function decideProjectInterestRow(
  db: Db,
  ctx: Ctx,
  id: string,
  status: 'accepted' | 'declined',
  decisionNote: string | undefined,
  resultingAssignmentId?: string,
) {
  await db
    .update(projectInterestRequests)
    .set({
      status,
      decisionNote,
      decidedByUserId: ctx.actor.userAccountId,
      decidedAt: new Date(),
      resultingAssignmentId,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(eq(projectInterestRequests.id, id));
}

export async function listAccountTransfers(
  db: Db,
  ctx: Ctx,
  query: ListAccountTransfersQuery,
) {
  const conditions = [
    eq(accountTransfers.churchId, ctx.churchId),
    isNull(accountTransfers.deletedAt),
  ];
  if (query.status) conditions.push(eq(accountTransfers.status, query.status));
  return db
    .select()
    .from(accountTransfers)
    .where(and(...conditions))
    .orderBy(desc(accountTransfers.transferDate), desc(accountTransfers.createdAt))
    .limit(query.limit);
}

export async function getAccountTransfer(db: Db, ctx: Ctx, id: string) {
  const [row] = await db
    .select()
    .from(accountTransfers)
    .where(
      and(
        eq(accountTransfers.id, id),
        eq(accountTransfers.churchId, ctx.churchId),
        isNull(accountTransfers.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function insertAccountTransfer(
  db: Db,
  ctx: Ctx,
  body: CreateAccountTransferBody,
  journalId: string,
) {
  const id = newId();
  await db.insert(accountTransfers).values({
    id,
    churchId: ctx.churchId,
    fromFinancialAccountId: body.fromFinancialAccountId,
    toFinancialAccountId: body.toFinancialAccountId,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    transferDate: body.transferDate,
    memo: body.memo,
    reference: body.reference,
    journalId,
    status: 'posted',
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function listAccountReconciliations(
  db: Db,
  ctx: Ctx,
  query: ListAccountReconciliationsQuery,
) {
  const conditions = [
    eq(accountReconciliations.churchId, ctx.churchId),
    isNull(accountReconciliations.deletedAt),
  ];
  if (query.financialAccountId) {
    conditions.push(
      eq(accountReconciliations.financialAccountId, query.financialAccountId),
    );
  }
  if (query.status) {
    conditions.push(eq(accountReconciliations.status, query.status));
  }
  return db
    .select()
    .from(accountReconciliations)
    .where(and(...conditions))
    .orderBy(desc(accountReconciliations.statementDate), desc(accountReconciliations.createdAt))
    .limit(query.limit);
}

export async function getAccountReconciliation(db: Db, ctx: Ctx, id: string) {
  const [row] = await db
    .select()
    .from(accountReconciliations)
    .where(
      and(
        eq(accountReconciliations.id, id),
        eq(accountReconciliations.churchId, ctx.churchId),
        isNull(accountReconciliations.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function findOpenAccountReconciliation(
  db: Db,
  ctx: Ctx,
  financialAccountId: string,
) {
  const [row] = await db
    .select()
    .from(accountReconciliations)
    .where(
      and(
        eq(accountReconciliations.churchId, ctx.churchId),
        eq(accountReconciliations.financialAccountId, financialAccountId),
        eq(accountReconciliations.status, 'open'),
        isNull(accountReconciliations.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function findLatestCompletedReconciliation(
  db: Db,
  ctx: Ctx,
  financialAccountId: string,
) {
  const [row] = await db
    .select()
    .from(accountReconciliations)
    .where(
      and(
        eq(accountReconciliations.churchId, ctx.churchId),
        eq(accountReconciliations.financialAccountId, financialAccountId),
        eq(accountReconciliations.status, 'completed'),
        isNull(accountReconciliations.deletedAt),
      ),
    )
    .orderBy(desc(accountReconciliations.statementDate), desc(accountReconciliations.completedAt))
    .limit(1);
  return row ?? null;
}

export async function insertAccountReconciliation(
  db: Db,
  ctx: Ctx,
  body: CreateAccountReconciliationBody,
  beginningBalanceMinor: number,
  currency: string,
) {
  const id = newId();
  await db.insert(accountReconciliations).values({
    id,
    churchId: ctx.churchId,
    financialAccountId: body.financialAccountId,
    statementDate: body.statementDate,
    statementBalanceMinor: body.statementBalanceMinor,
    beginningBalanceMinor,
    currency,
    status: 'open',
    note: body.note,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return id;
}

export async function markReconciliationCompleted(
  db: Db,
  ctx: Ctx,
  id: string,
) {
  await db
    .update(accountReconciliations)
    .set({
      status: 'completed',
      completedAt: new Date(),
      completedBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(accountReconciliations.id, id),
        eq(accountReconciliations.churchId, ctx.churchId),
      ),
    );
}

export async function markReconciliationCancelled(
  db: Db,
  ctx: Ctx,
  id: string,
) {
  await db
    .update(accountReconciliations)
    .set({
      status: 'cancelled',
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(accountReconciliations.id, id),
        eq(accountReconciliations.churchId, ctx.churchId),
      ),
    );
}

export async function listClearedJournalLineIds(
  db: Db,
  reconciliationId: string,
) {
  const rows = await db
    .select({ journalLineId: accountReconciliationClears.journalLineId })
    .from(accountReconciliationClears)
    .where(eq(accountReconciliationClears.reconciliationId, reconciliationId));
  return rows.map((r) => r.journalLineId);
}

export async function replaceReconciliationClears(
  db: Db,
  ctx: Ctx,
  reconciliationId: string,
  journalLineIds: string[],
) {
  await db
    .delete(accountReconciliationClears)
    .where(eq(accountReconciliationClears.reconciliationId, reconciliationId));
  for (const journalLineId of journalLineIds) {
    await db.insert(accountReconciliationClears).values({
      id: newId(),
      churchId: ctx.churchId,
      reconciliationId,
      journalLineId,
      createdBy: ctx.actor.userAccountId,
    });
  }
}

export async function deleteReconciliationClears(db: Db, reconciliationId: string) {
  await db
    .delete(accountReconciliationClears)
    .where(eq(accountReconciliationClears.reconciliationId, reconciliationId));
}

/** Cleared net (debit − credit) for lines on this recon. */
export async function sumClearedNetMinor(db: Db, reconciliationId: string) {
  const [row] = await db
    .select({
      net: sql<number>`coalesce(sum(${journalLines.debitMinor} - ${journalLines.creditMinor}), 0)::int`,
    })
    .from(accountReconciliationClears)
    .innerJoin(
      journalLines,
      eq(journalLines.id, accountReconciliationClears.journalLineId),
    )
    .where(eq(accountReconciliationClears.reconciliationId, reconciliationId));
  return Number(row?.net ?? 0);
}

/**
 * Posted lines on a ledger account up to statement date that are not cleared
 * on any completed reconciliation (available for the open session).
 */
export async function listReconcilableJournalLines(
  db: Db,
  ctx: Ctx,
  ledgerAccountId: string,
  statementDate: string,
  currentReconciliationId: string,
) {
  const result = await db.execute(sql`
    SELECT
      jl.id AS "id",
      jl.journal_id AS "journalId",
      j.entry_number AS "entryNumber",
      j.journal_date AS "journalDate",
      jl.debit_minor AS "debitMinor",
      jl.credit_minor AS "creditMinor",
      jl.currency AS "currency",
      jl.memo AS "memo",
      j.memo AS "journalMemo",
      EXISTS (
        SELECT 1 FROM account_reconciliation_clears c
        WHERE c.journal_line_id = jl.id
          AND c.reconciliation_id = ${currentReconciliationId}::uuid
      ) AS "cleared"
    FROM journal_lines jl
    JOIN journals j ON j.id = jl.journal_id
    WHERE j.church_id = ${ctx.churchId}::uuid
      AND j.status = 'posted'
      AND j.deleted_at IS NULL
      AND jl.deleted_at IS NULL
      AND jl.account_id = ${ledgerAccountId}::uuid
      AND j.journal_date <= ${statementDate}
      AND NOT EXISTS (
        SELECT 1
        FROM account_reconciliation_clears c
        JOIN account_reconciliations r ON r.id = c.reconciliation_id
        WHERE c.journal_line_id = jl.id
          AND r.status = 'completed'
          AND r.deleted_at IS NULL
      )
    ORDER BY j.journal_date ASC, j.entry_number ASC, jl.id ASC
    LIMIT 500
  `);
  return rowsOf(result).map((r) => ({
    id: String(r.id),
    journalId: String(r.journalId),
    entryNumber: String(r.entryNumber),
    journalDate: String(r.journalDate),
    debitMinor: Number(r.debitMinor ?? 0),
    creditMinor: Number(r.creditMinor ?? 0),
    currency: String(r.currency ?? 'TZS'),
    memo: r.memo != null ? String(r.memo) : null,
    journalMemo: r.journalMemo != null ? String(r.journalMemo) : null,
    cleared: Boolean(r.cleared),
  }));
}

export async function assertJournalLinesBelongToLedger(
  db: Db,
  ctx: Ctx,
  ledgerAccountId: string,
  journalLineIds: string[],
  statementDate: string,
) {
  if (journalLineIds.length === 0) return;
  const result = await db.execute(sql`
    SELECT jl.id AS "id"
    FROM journal_lines jl
    JOIN journals j ON j.id = jl.journal_id
    WHERE j.church_id = ${ctx.churchId}::uuid
      AND j.status = 'posted'
      AND j.deleted_at IS NULL
      AND jl.deleted_at IS NULL
      AND jl.account_id = ${ledgerAccountId}::uuid
      AND j.journal_date <= ${statementDate}
      AND jl.id IN (${sql.join(journalLineIds.map((id) => sql`${id}::uuid`), sql`, `)})
  `);
  const found = new Set(rowsOf(result).map((r) => String(r.id)));
  for (const id of journalLineIds) {
    if (!found.has(id)) {
      throw new Error(`INVALID_LINE:${id}`);
    }
  }
}
