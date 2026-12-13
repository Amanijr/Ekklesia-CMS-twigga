import type { Ctx } from '@/platform/auth';
import { newId } from '@/platform/db/ids';
import type {
  CreateAccountBody,
  CreateAccountReconciliationBody,
  CreateAccountTransferBody,
  CreateFinanceCategoryBody,
  CreateFinancialAccountBody,
  CreateFinancialYearBody,
  CreateFundBody,
  CreateJournalBody,
  CreateOfferingBody,
  CreatePledgeApplicationBody,
  CreatePledgeBody,
  CreateProjectAssignmentBody,
  CreateProjectBody,
  CreateProjectCommitmentBody,
  CreateProjectContributionBody,
  ExpressProjectInterestBody,
  ListAccountReconciliationsQuery,
  ListAccountTransfersQuery,
  ListFinanceCategoriesQuery,
  ListFinancialAccountsQuery,
  ListJournalsQuery,
  ListOfferingsQuery,
  ListProjectsQuery,
  ListUnpaidPledgesQuery,
  UpdateAccountBody,
  UpdateFinanceCategoryBody,
  UpdateFinancialAccountBody,
  UpdateFundBody,
  UpdateProjectBody,
} from './schemas';
import {
  auditStamp,
  getChildFinanceDoc,
  getChurchFinanceDoc,
  listChildFinanceDocs,
  listChurchFinanceDocs,
  patchChildFinanceDoc,
  patchChurchFinanceDoc,
  saveChildFinanceDoc,
  saveChurchFinanceDoc,
} from './docs-twigga';

function sortBy(rows: Record<string, unknown>[], key: string, dir: 'asc' | 'desc') {
  return [...rows].sort((a, b) => {
    const cmp = String(a[key] ?? '').localeCompare(String(b[key] ?? ''));
    return dir === 'asc' ? cmp : -cmp;
  });
}

async function journalsWithLines(ctx: Ctx) {
  return listChurchFinanceDocs(ctx, 'journals');
}

function linesOf(journal: Record<string, unknown>) {
  const lines = Array.isArray(journal.lines) ? journal.lines : [];
  return lines
    .filter((l): l is Record<string, unknown> => !!l && typeof l === 'object')
    .filter((l) => !l.deletedAt);
}

export async function listFundsTwigga(ctx: Ctx) {
  return sortBy(await listChurchFinanceDocs(ctx, 'funds'), 'code', 'asc');
}
export async function getFundTwigga(ctx: Ctx, id: string) {
  return getChurchFinanceDoc(ctx, 'funds', id);
}
export async function insertFundTwigga(ctx: Ctx, body: CreateFundBody) {
  const id = newId();
  await saveChurchFinanceDoc(ctx, 'funds', {
    id,
    churchId: ctx.churchId,
    code: body.code,
    name: body.name,
    fundType: body.fundType ?? 'unrestricted',
    status: body.status ?? 'active',
    ...auditStamp(ctx),
  });
  return id;
}
export async function updateFundTwigga(ctx: Ctx, id: string, body: UpdateFundBody) {
  await patchChurchFinanceDoc(ctx, 'funds', id, {
    ...(body.name !== undefined ? { name: body.name } : {}),
    ...(body.fundType !== undefined ? { fundType: body.fundType } : {}),
    ...(body.status !== undefined ? { status: body.status } : {}),
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function listAccountsTwigga(ctx: Ctx) {
  return sortBy(await listChurchFinanceDocs(ctx, 'accounts'), 'code', 'asc');
}
export async function getAccountTwigga(ctx: Ctx, id: string) {
  return getChurchFinanceDoc(ctx, 'accounts', id);
}
export async function insertAccountTwigga(ctx: Ctx, body: CreateAccountBody) {
  const id = newId();
  await saveChurchFinanceDoc(ctx, 'accounts', {
    id,
    churchId: ctx.churchId,
    code: body.code,
    name: body.name,
    accountType: body.accountType,
    parentId: body.parentId ?? null,
    status: body.status ?? 'active',
    ...auditStamp(ctx),
  });
  return id;
}
export async function updateAccountTwigga(ctx: Ctx, id: string, body: UpdateAccountBody) {
  await patchChurchFinanceDoc(ctx, 'accounts', id, {
    ...(body.name !== undefined ? { name: body.name } : {}),
    ...(body.parentId !== undefined ? { parentId: body.parentId } : {}),
    ...(body.status !== undefined ? { status: body.status } : {}),
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function listFinancialAccountsTwigga(
  ctx: Ctx,
  query: ListFinancialAccountsQuery = { limit: 100 },
) {
  let rows = await listChurchFinanceDocs(ctx, 'financial_accounts');
  if (query.status) rows = rows.filter((r) => r.status === query.status);
  if (query.kind) rows = rows.filter((r) => r.kind === query.kind);
  return sortBy(rows, 'code', 'asc').slice(0, query.limit);
}
export async function getFinancialAccountTwigga(ctx: Ctx, id: string) {
  return getChurchFinanceDoc(ctx, 'financial_accounts', id);
}
export async function insertFinancialAccountTwigga(
  ctx: Ctx,
  body: CreateFinancialAccountBody,
) {
  const id = newId();
  await saveChurchFinanceDoc(ctx, 'financial_accounts', {
    id,
    churchId: ctx.churchId,
    code: body.code,
    name: body.name,
    kind: body.kind,
    ledgerAccountId: body.ledgerAccountId,
    currency: body.currency ?? 'TZS',
    status: body.status ?? 'active',
    ...auditStamp(ctx),
  });
  return id;
}
export async function updateFinancialAccountTwigga(
  ctx: Ctx,
  id: string,
  body: UpdateFinancialAccountBody,
) {
  await patchChurchFinanceDoc(ctx, 'financial_accounts', id, {
    ...(body.name !== undefined ? { name: body.name } : {}),
    ...(body.kind !== undefined ? { kind: body.kind } : {}),
    ...(body.ledgerAccountId !== undefined
      ? { ledgerAccountId: body.ledgerAccountId }
      : {}),
    ...(body.currency !== undefined ? { currency: body.currency } : {}),
    ...(body.status !== undefined ? { status: body.status } : {}),
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function listFinanceCategoriesTwigga(
  ctx: Ctx,
  query: ListFinanceCategoriesQuery = { limit: 100 },
) {
  let rows = await listChurchFinanceDocs(ctx, 'finance_categories');
  if (query.kind) rows = rows.filter((r) => r.kind === query.kind);
  if (query.status) rows = rows.filter((r) => r.status === query.status);
  return rows
    .sort((a, b) => {
      const kind = String(a.kind).localeCompare(String(b.kind));
      if (kind !== 0) return kind;
      return String(a.code).localeCompare(String(b.code));
    })
    .slice(0, query.limit);
}
export async function getFinanceCategoryTwigga(ctx: Ctx, id: string) {
  return getChurchFinanceDoc(ctx, 'finance_categories', id);
}
export async function getFinanceCategoryByCodeTwigga(
  ctx: Ctx,
  kind: 'income' | 'expense',
  code: string,
) {
  const rows = await listChurchFinanceDocs(ctx, 'finance_categories');
  return rows.find((r) => r.kind === kind && r.code === code) ?? null;
}
export async function insertFinanceCategoryTwigga(
  ctx: Ctx,
  body: CreateFinanceCategoryBody,
) {
  const id = newId();
  await saveChurchFinanceDoc(ctx, 'finance_categories', {
    id,
    churchId: ctx.churchId,
    kind: body.kind,
    code: body.code,
    name: body.name,
    defaultAccountId: body.defaultAccountId,
    defaultFundId: body.defaultFundId ?? null,
    status: body.status ?? 'active',
    ...auditStamp(ctx),
  });
  return id;
}
export async function updateFinanceCategoryTwigga(
  ctx: Ctx,
  id: string,
  body: UpdateFinanceCategoryBody,
) {
  await patchChurchFinanceDoc(ctx, 'finance_categories', id, {
    ...(body.name !== undefined ? { name: body.name } : {}),
    ...(body.defaultAccountId !== undefined
      ? { defaultAccountId: body.defaultAccountId }
      : {}),
    ...(body.defaultFundId !== undefined ? { defaultFundId: body.defaultFundId } : {}),
    ...(body.status !== undefined ? { status: body.status } : {}),
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function accountBalancesFromPostedTwigga(
  ctx: Ctx,
  accountIds: string[],
  from?: string,
  to?: string,
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (accountIds.length === 0) return map;
  const wanted = new Set(accountIds);
  const journals = await journalsWithLines(ctx);
  for (const journal of journals) {
    if (journal.status !== 'posted') continue;
    const day = String(journal.journalDate);
    if (from && day < from) continue;
    if (to && day > to) continue;
    for (const line of linesOf(journal)) {
      const accountId = String(line.accountId);
      if (!wanted.has(accountId)) continue;
      const net = Number(line.debitMinor ?? 0) - Number(line.creditMinor ?? 0);
      map.set(accountId, (map.get(accountId) ?? 0) + net);
    }
  }
  return map;
}

export async function postedIncomeExpenseTwigga(
  ctx: Ctx,
  from?: string,
  to?: string,
) {
  const [journals, accounts] = await Promise.all([
    journalsWithLines(ctx),
    listChurchFinanceDocs(ctx, 'accounts'),
  ]);
  const typeById = new Map(accounts.map((a) => [String(a.id), String(a.accountType)]));
  let incomeMinor = 0;
  let expenseMinor = 0;
  let currency = 'TZS';
  for (const journal of journals) {
    if (journal.status !== 'posted') continue;
    const day = String(journal.journalDate);
    if (from && day < from) continue;
    if (to && day > to) continue;
    for (const line of linesOf(journal)) {
      currency = String(line.currency ?? 'TZS');
      const debit = Number(line.debitMinor ?? 0);
      const credit = Number(line.creditMinor ?? 0);
      const type = typeById.get(String(line.accountId));
      if (type === 'income') incomeMinor += credit - debit;
      if (type === 'expense') expenseMinor += debit - credit;
    }
  }
  return { incomeMinor, expenseMinor, currency };
}

export async function listFinancialYearsTwigga(ctx: Ctx) {
  return sortBy(await listChurchFinanceDocs(ctx, 'financial_years'), 'startsOn', 'desc');
}
export async function getFinancialYearTwigga(ctx: Ctx, id: string) {
  return getChurchFinanceDoc(ctx, 'financial_years', id);
}
export async function insertFinancialYearTwigga(
  ctx: Ctx,
  body: CreateFinancialYearBody,
) {
  const id = newId();
  await saveChurchFinanceDoc(ctx, 'financial_years', {
    id,
    churchId: ctx.churchId,
    label: body.label,
    startsOn: body.startsOn,
    endsOn: body.endsOn,
    status: body.status ?? 'open',
    ...auditStamp(ctx),
  });
  return id;
}
export async function findOpenFinancialYearCoveringTwigga(
  ctx: Ctx,
  onDate: string,
) {
  const rows = (await listChurchFinanceDocs(ctx, 'financial_years'))
    .filter((r) => r.status === 'open')
    .filter((r) => String(r.startsOn) <= onDate && String(r.endsOn) >= onDate);
  return sortBy(rows, 'startsOn', 'desc')[0] ?? null;
}

export async function listOfferingsTwigga(ctx: Ctx, query: ListOfferingsQuery) {
  let rows = await listChurchFinanceDocs(ctx, 'offerings');
  if (query.serviceDate) rows = rows.filter((r) => r.serviceDate === query.serviceDate);
  if (query.status) rows = rows.filter((r) => r.status === query.status);
  return sortBy(rows, 'serviceDate', 'desc').slice(0, query.limit);
}
export async function getOfferingTwigga(ctx: Ctx, id: string) {
  return getChurchFinanceDoc(ctx, 'offerings', id);
}
export async function insertOfferingTwigga(
  ctx: Ctx,
  body: CreateOfferingBody & {
    incomeAccountId?: string;
    depositAccountId?: string;
    fundId?: string;
  },
) {
  const id = newId();
  await saveChurchFinanceDoc(ctx, 'offerings', {
    id,
    churchId: ctx.churchId,
    serviceDate: body.serviceDate,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    fundId: body.fundId ?? null,
    incomeAccountId: body.incomeAccountId ?? null,
    depositAccountId: body.depositAccountId ?? null,
    categoryId: body.categoryId ?? null,
    financialAccountId: body.financialAccountId ?? null,
    paymentMethod: body.paymentMethod ?? null,
    reference: body.reference ?? null,
    personId: body.personId ?? null,
    note: body.note ?? null,
    attachmentMediaId: body.attachmentMediaId ?? null,
    status: 'recorded',
    journalId: null,
    ...auditStamp(ctx),
  });
  return id;
}
export async function updateOfferingTwigga(
  ctx: Ctx,
  offeringId: string,
  patch: Record<string, unknown>,
) {
  const next: Record<string, unknown> = { updatedBy: ctx.actor.userAccountId };
  for (const key of [
    'serviceDate',
    'amountMinor',
    'currency',
    'fundId',
    'incomeAccountId',
    'depositAccountId',
    'categoryId',
    'financialAccountId',
    'paymentMethod',
    'reference',
    'note',
    'attachmentMediaId',
  ]) {
    if (patch[key] !== undefined) next[key] = patch[key];
  }
  if (patch.resubmit) {
    next.status = 'recorded';
    next.rejectedAt = null;
    next.rejectedBy = null;
    next.rejectionReason = null;
  }
  await patchChurchFinanceDoc(ctx, 'offerings', offeringId, next);
}
export async function markOfferingVerifiedTwigga(
  ctx: Ctx,
  offeringId: string,
  note?: string,
) {
  await patchChurchFinanceDoc(ctx, 'offerings', offeringId, {
    status: 'verified',
    verifiedAt: new Date().toISOString(),
    verifiedBy: ctx.actor.userAccountId,
    verificationNote: note ?? null,
    rejectedAt: null,
    rejectedBy: null,
    rejectionReason: null,
    updatedBy: ctx.actor.userAccountId,
  });
}
export async function markOfferingRejectedTwigga(
  ctx: Ctx,
  offeringId: string,
  reason: string | undefined,
) {
  await patchChurchFinanceDoc(ctx, 'offerings', offeringId, {
    status: 'rejected',
    rejectedAt: new Date().toISOString(),
    rejectedBy: ctx.actor.userAccountId,
    rejectionReason: reason ?? null,
    updatedBy: ctx.actor.userAccountId,
  });
}
export async function linkOfferingJournalTwigga(
  ctx: Ctx,
  offeringId: string,
  journalId: string,
) {
  await patchChurchFinanceDoc(ctx, 'offerings', offeringId, {
    journalId,
    status: 'posted',
    updatedBy: ctx.actor.userAccountId,
  });
}
export async function offeringDailySummaryTwigga(ctx: Ctx, serviceDate: string) {
  const rows = (await listChurchFinanceDocs(ctx, 'offerings')).filter(
    (r) => r.serviceDate === serviceDate,
  );
  const groups = new Map<string, {
    categoryId: string | null;
    status: string;
    currency: string;
    count: number;
    amountMinor: number;
  }>();
  for (const row of rows) {
    const key = `${row.categoryId ?? ''}|${row.status}|${row.currency}`;
    const current = groups.get(key) ?? {
      categoryId: (row.categoryId as string | null) ?? null,
      status: String(row.status),
      currency: String(row.currency ?? 'TZS'),
      count: 0,
      amountMinor: 0,
    };
    current.count += 1;
    current.amountMinor += Number(row.amountMinor ?? 0);
    groups.set(key, current);
  }
  return [...groups.values()];
}
export async function listMyAttributedOfferingsTwigga(
  ctx: Ctx,
  personId: string,
  limit: number,
) {
  const [offerings, categories] = await Promise.all([
    listChurchFinanceDocs(ctx, 'offerings'),
    listChurchFinanceDocs(ctx, 'finance_categories'),
  ]);
  const byId = new Map(categories.map((c) => [String(c.id), c]));
  return offerings
    .filter((o) => String(o.personId) === personId)
    .filter((o) => o.status === 'verified' || o.status === 'posted')
    .sort((a, b) => {
      const date = String(b.serviceDate).localeCompare(String(a.serviceDate));
      if (date !== 0) return date;
      return String(b.createdAt).localeCompare(String(a.createdAt));
    })
    .slice(0, limit)
    .map((offering) => {
      const category = offering.categoryId
        ? byId.get(String(offering.categoryId))
        : undefined;
      return {
        offering,
        categoryCode: category ? String(category.code) : null,
        categoryName: category ? String(category.name) : null,
      };
    });
}

export async function listPledgesTwigga(ctx: Ctx) {
  return sortBy(await listChurchFinanceDocs(ctx, 'pledges'), 'createdAt', 'desc').slice(0, 100);
}
export async function getPledgeTwigga(ctx: Ctx, id: string) {
  return getChurchFinanceDoc(ctx, 'pledges', id);
}
export async function insertPledgeTwigga(ctx: Ctx, body: CreatePledgeBody) {
  const id = newId();
  await saveChurchFinanceDoc(ctx, 'pledges', {
    id,
    churchId: ctx.churchId,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    personId: body.personId ?? null,
    householdId: body.householdId ?? null,
    fundId: body.fundId ?? null,
    dueOn: body.dueOn ?? null,
    status: 'open',
    ...auditStamp(ctx),
  });
  return id;
}
export async function insertPledgeFollowUpTwigga(
  ctx: Ctx,
  pledgeId: string,
  note: string,
) {
  const id = newId();
  await saveChildFinanceDoc(ctx.churchId, 'pledge_follow_ups', {
    id,
    churchId: ctx.churchId,
    pledgeId,
    userId: ctx.actor.userAccountId,
    note,
    followedUpAt: new Date().toISOString(),
    ...auditStamp(ctx),
  });
  return id;
}
export async function insertPledgeApplicationTwigga(
  ctx: Ctx,
  pledgeId: string,
  body: CreatePledgeApplicationBody,
) {
  const id = newId();
  await saveChildFinanceDoc(ctx.churchId, 'pledge_applications', {
    id,
    churchId: ctx.churchId,
    pledgeId,
    journalId: body.journalId,
    amountMinor: body.amountMinor,
    ...auditStamp(ctx),
  });
  return id;
}
export async function getPledgeApplicationTwigga(churchId: string, id: string) {
  return getChildFinanceDoc(churchId, 'pledge_applications', id);
}
export async function sumPledgeApplicationsTwigga(churchId: string, pledgeId: string) {
  const rows = await listChildFinanceDocs(churchId, 'pledge_applications');
  return rows
    .filter((r) => String(r.pledgeId) === pledgeId)
    .reduce((sum, r) => sum + Number(r.amountMinor ?? 0), 0);
}
export async function updatePledgeStatusTwigga(
  ctx: Ctx,
  pledgeId: string,
  status: string,
) {
  await patchChurchFinanceDoc(ctx, 'pledges', pledgeId, {
    status,
    updatedBy: ctx.actor.userAccountId,
  });
}
export async function listUnpaidPledgesTwigga(
  ctx: Ctx,
  query: ListUnpaidPledgesQuery & { personId?: string },
) {
  const asOf = query.asOf ?? new Date().toISOString().slice(0, 10);
  let rows = (await listChurchFinanceDocs(ctx, 'pledges')).filter(
    (r) =>
      (r.status === 'open' || r.status === 'partial') &&
      r.dueOn &&
      String(r.dueOn) <= asOf,
  );
  if (query.personId) rows = rows.filter((r) => String(r.personId) === query.personId);
  return sortBy(rows, 'dueOn', 'asc').slice(0, query.limit);
}

export async function getJournalTwigga(ctx: Ctx, id: string) {
  const row = await getChurchFinanceDoc(ctx, 'journals', id);
  if (!row) return null;
  const journal = { ...row };
  delete journal.lines;
  return journal;
}
export async function listJournalsTwigga(ctx: Ctx, query: ListJournalsQuery) {
  let rows = await listChurchFinanceDocs(ctx, 'journals');
  if (query.status) rows = rows.filter((r) => r.status === query.status);
  if (query.financialYearId) {
    rows = rows.filter((r) => String(r.financialYearId) === query.financialYearId);
  }
  return rows
    .sort((a, b) => {
      const date = String(b.journalDate).localeCompare(String(a.journalDate));
      if (date !== 0) return date;
      return String(b.createdAt).localeCompare(String(a.createdAt));
    })
    .slice(0, query.limit)
    .map((row) => {
      const journal = { ...row };
      delete journal.lines;
      return journal;
    });
}

async function findJournalById(churchId: string, journalId: string) {
  const indexed = await getChildFinanceDoc(churchId, 'journal_index', journalId);
  return indexed;
}

export async function listJournalLinesForTwigga(ctx: Ctx, journalIds: string[]) {
  if (journalIds.length === 0) return [];
  const out: Record<string, unknown>[] = [];
  for (const journalId of journalIds) {
    const journal = await getChurchFinanceDoc(ctx, 'journals', journalId);
    const source =
      journal ?? (await findJournalById(ctx.churchId, journalId));
    if (!source) continue;
    const lines = Array.isArray(source.lines) ? source.lines : [];
    for (const line of lines) {
      if (!line || typeof line !== 'object') continue;
      const row = line as Record<string, unknown>;
      if (row.deletedAt) continue;
      out.push({ ...row, journalId });
    }
  }
  return out;
}
export async function listJournalLinesTwigga(ctx: Ctx, journalId: string) {
  return listJournalLinesForTwigga(ctx, [journalId]);
}

async function writeJournal(
  ctx: Ctx,
  doc: Record<string, unknown>,
) {
  await saveChurchFinanceDoc(ctx, 'journals', doc);
  await saveChildFinanceDoc(ctx.churchId, 'journal_index', {
    id: String(doc.id),
    churchId: ctx.churchId,
    lines: doc.lines ?? [],
    deletedAt: null,
  });
}

export async function insertJournalTwigga(ctx: Ctx, body: CreateJournalBody) {
  const id = newId();
  const stamp = auditStamp(ctx);
  const lines = body.lines.map((line) => ({
    id: newId(),
    journalId: id,
    accountId: line.accountId,
    fundId: line.fundId ?? null,
    debitMinor: line.debitMinor,
    creditMinor: line.creditMinor,
    currency: line.currency ?? 'TZS',
    memo: line.memo ?? null,
    ...stamp,
  }));
  await writeJournal(ctx, {
    id,
    churchId: ctx.churchId,
    financialYearId: body.financialYearId,
    entryNumber: body.entryNumber,
    journalDate: body.journalDate,
    memo: body.memo ?? null,
    paymentMethod: body.paymentMethod ?? null,
    reversesEntryId: null,
    status: 'draft',
    postedAt: null,
    lines,
    ...stamp,
  });
  return id;
}
export async function markJournalPostedTwigga(ctx: Ctx, id: string) {
  const current = await getChurchFinanceDoc(ctx, 'journals', id);
  if (!current) return;
  await writeJournal(ctx, {
    ...current,
    status: 'posted',
    postedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
    updatedAt: new Date().toISOString(),
  });
}
export async function markJournalReversedTwigga(ctx: Ctx, id: string) {
  const current = await getChurchFinanceDoc(ctx, 'journals', id);
  if (!current) return;
  await writeJournal(ctx, {
    ...current,
    status: 'reversed',
    updatedBy: ctx.actor.userAccountId,
    updatedAt: new Date().toISOString(),
  });
}
export async function findReversalForJournalTwigga(ctx: Ctx, originalId: string) {
  const rows = await listChurchFinanceDocs(ctx, 'journals');
  const found = rows.find((r) => String(r.reversesEntryId) === originalId);
  if (!found) return null;
  const journal = { ...found };
  delete journal.lines;
  return journal;
}
export async function insertReversingJournalTwigga(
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
  const stamp = auditStamp(ctx);
  const lines = input.lines.map((line) => ({
    id: newId(),
    journalId: id,
    accountId: line.accountId,
    fundId: line.fundId ?? null,
    debitMinor: line.debitMinor,
    creditMinor: line.creditMinor,
    currency: line.currency,
    memo: line.memo ?? null,
    ...stamp,
  }));
  await writeJournal(ctx, {
    id,
    churchId: ctx.churchId,
    financialYearId: input.financialYearId,
    entryNumber: input.entryNumber,
    journalDate: input.journalDate,
    memo: input.memo ?? null,
    paymentMethod: input.paymentMethod ?? null,
    reversesEntryId: input.reversesEntryId,
    status: 'posted',
    postedAt: new Date().toISOString(),
    lines,
    ...stamp,
  });
  return id;
}
export async function countDraftJournalsForYearTwigga(
  ctx: Ctx,
  financialYearId: string,
) {
  return (await listChurchFinanceDocs(ctx, 'journals')).filter(
    (j) => String(j.financialYearId) === financialYearId && j.status === 'draft',
  ).length;
}
export async function closeFinancialYearTwigga(ctx: Ctx, id: string) {
  await patchChurchFinanceDoc(ctx, 'financial_years', id, {
    status: 'closed',
    updatedBy: ctx.actor.userAccountId,
  });
}
export async function getBudgetTwigga(ctx: Ctx, id: string) {
  return getChurchFinanceDoc(ctx, 'budgets', id);
}

function defaultProjectCode(id: string): string {
  return `PRJ-${id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

export async function insertProjectTwigga(ctx: Ctx, body: CreateProjectBody) {
  const id = newId();
  await saveChurchFinanceDoc(ctx, 'projects', {
    id,
    churchId: ctx.churchId,
    code: body.code ?? defaultProjectCode(id),
    name: body.name,
    description: body.description ?? null,
    purpose: body.purpose ?? null,
    contributionPolicy: body.contributionPolicy ?? 'voluntary',
    organisationalUnitId: body.organisationalUnitId ?? null,
    fundId: body.fundId ?? null,
    budgetId: body.budgetId ?? null,
    ownerPersonId: body.ownerPersonId ?? null,
    targetAmountMinor: body.targetAmountMinor ?? null,
    currency: body.currency ?? 'TZS',
    status: body.status ?? 'active',
    startsOn: body.startsOn ?? null,
    endsOn: body.endsOn ?? null,
    ...auditStamp(ctx),
  });
  return id;
}
export async function listProjectMediaTwigga(churchId: string, projectId: string) {
  return sortBy(
    (await listChildFinanceDocs(churchId, 'project_media')).filter(
      (r) => String(r.projectId) === projectId,
    ),
    'sortOrder',
    'asc',
  );
}
export async function listProjectMediaForProjectsTwigga(churchId: string, projectIds: string[]) {
  if (projectIds.length === 0) return [];
  const wanted = new Set(projectIds);
  return (await listChildFinanceDocs(churchId, 'project_media'))
    .filter((r) => wanted.has(String(r.projectId)))
    .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0));
}
export async function replaceProjectMediaTwigga(
  ctx: Ctx,
  projectId: string,
  mediaIds: string[],
) {
  const existing = await listProjectMediaTwigga(ctx.churchId, projectId);
  const now = new Date().toISOString();
  for (const row of existing) {
    await saveChildFinanceDoc(ctx.churchId, 'project_media', {
      ...row,
      deletedAt: now,
      updatedAt: now,
      updatedBy: ctx.actor.userAccountId,
    });
  }
  for (const [index, mediaAssetId] of mediaIds.entries()) {
    await saveChildFinanceDoc(ctx.churchId, 'project_media', {
      id: newId(),
      churchId: ctx.churchId,
      projectId,
      mediaAssetId,
      sortOrder: index,
      caption: null,
      ...auditStamp(ctx),
    });
  }
}
export async function updateProjectTwigga(
  ctx: Ctx,
  id: string,
  body: UpdateProjectBody,
) {
  const patch: Record<string, unknown> = { updatedBy: ctx.actor.userAccountId };
  for (const [key, value] of Object.entries(body)) {
    if (value !== undefined) patch[key] = value;
  }
  await patchChurchFinanceDoc(ctx, 'projects', id, patch);
}
export async function setProjectLifecycleStatusTwigga(
  ctx: Ctx,
  id: string,
  status: string,
  extras?: Record<string, unknown>,
) {
  await patchChurchFinanceDoc(ctx, 'projects', id, {
    status,
    ...(extras ?? {}),
    updatedBy: ctx.actor.userAccountId,
  });
}
export async function findPendingProjectApprovalTwigga(
  ctx: Ctx,
  projectId: string,
) {
  const { twiggaQueryDocuments } = await import('@/platform/twigga/document');
  const { churchCollection } = await import('@/platform/db/tenant-docs');
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'approval_requests'),
    { limit: 500 },
  );
  const found = rows.find(
    (r) =>
      !r.fields.deletedAt &&
      String(r.fields.churchId) === ctx.churchId &&
      r.fields.subjectType === 'project' &&
      String(r.fields.subjectId) === projectId &&
      r.fields.status === 'pending',
  );
  return found ? found.fields : null;
}
export async function getProjectTwigga(ctx: Ctx, id: string) {
  return getChurchFinanceDoc(ctx, 'projects', id);
}
export async function listProjectsTwigga(ctx: Ctx, query: ListProjectsQuery) {
  let rows = await listChurchFinanceDocs(ctx, 'projects');
  if (query.status) rows = rows.filter((r) => r.status === query.status);
  return sortBy(rows, 'createdAt', 'desc').slice(0, query.limit);
}
export async function listProjectAssignmentsTwigga(churchId: string, projectId: string) {
  return sortBy(
    (await listChildFinanceDocs(churchId, 'project_assignments')).filter(
      (r) => String(r.projectId) === projectId,
    ),
    'createdAt',
    'asc',
  );
}
export async function listProjectContributionsTwigga(churchId: string, projectId: string) {
  return sortBy(
    (await listChildFinanceDocs(churchId, 'project_contributions')).filter(
      (r) => String(r.projectId) === projectId,
    ),
    'contributedOn',
    'desc',
  );
}
export async function sumProjectContributionsByStatusTwigga(
  churchId: string,
  projectId: string,
  status: 'pending' | 'posted' | 'rejected',
) {
  return (await listProjectContributionsTwigga(churchId, projectId))
    .filter((r) => r.status === status)
    .reduce((sum, r) => sum + Number(r.amountMinor ?? 0), 0);
}
export async function sumProjectContributionsTwigga(churchId: string, projectId: string) {
  return sumProjectContributionsByStatusTwigga(churchId, projectId, 'posted');
}
export async function sumProjectCommitmentsTwigga(churchId: string, projectId: string) {
  return (await listChildFinanceDocs(churchId, 'project_commitments'))
    .filter((r) => String(r.projectId) === projectId && r.status !== 'cancelled')
    .reduce((sum, r) => sum + Number(r.amountMinor ?? 0), 0);
}
export async function listProjectCommitmentsTwigga(churchId: string, projectId: string) {
  return sortBy(
    (await listChildFinanceDocs(churchId, 'project_commitments')).filter(
      (r) => String(r.projectId) === projectId,
    ),
    'createdAt',
    'desc',
  );
}
export async function getProjectCommitmentTwigga(churchId: string, id: string) {
  return getChildFinanceDoc(churchId, 'project_commitments', id);
}
export async function insertProjectCommitmentTwigga(
  ctx: Ctx,
  projectId: string,
  body: CreateProjectCommitmentBody & { personId: string },
) {
  const id = newId();
  await saveChildFinanceDoc(ctx.churchId, 'project_commitments', {
    id,
    churchId: ctx.churchId,
    projectId,
    personId: body.personId,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    status: 'open',
    dueOn: body.dueOn ?? null,
    ...auditStamp(ctx),
  });
  return id;
}
export async function setProjectCommitmentStatusTwigga(
  ctx: Ctx,
  id: string,
  status: string,
) {
  await patchChildFinanceDoc(ctx.churchId, 'project_commitments', id, {
    status,
    updatedBy: ctx.actor.userAccountId,
  });
}
export async function sumPostedAgainstCommitmentTwigga(churchId: string, commitmentId: string) {
  return (await listChildFinanceDocs(churchId, 'project_contributions'))
    .filter(
      (r) => String(r.commitmentId) === commitmentId && r.status === 'posted',
    )
    .reduce((sum, r) => sum + Number(r.amountMinor ?? 0), 0);
}
export async function findAllocatableCommitmentTwigga(churchId: string, projectId: string,
  personId: string,) {
  const rows = sortBy(
    (await listChildFinanceDocs(churchId, 'project_commitments')).filter(
      (r) =>
        String(r.projectId) === projectId &&
        String(r.personId) === personId &&
        (r.status === 'open' || r.status === 'partial'),
    ),
    'createdAt',
    'asc',
  );
  return rows[0] ?? null;
}
export async function insertProjectAssignmentTwigga(
  ctx: Ctx,
  projectId: string,
  body: CreateProjectAssignmentBody,
) {
  const id = newId();
  await saveChildFinanceDoc(ctx.churchId, 'project_assignments', {
    id,
    churchId: ctx.churchId,
    projectId,
    personId: body.personId,
    role: body.role ?? null,
    status: body.status ?? 'active',
    ...auditStamp(ctx),
  });
  return id;
}
export async function getProjectAssignmentTwigga(churchId: string, id: string) {
  return getChildFinanceDoc(churchId, 'project_assignments', id);
}
export async function insertProjectContributionTwigga(
  ctx: Ctx,
  projectId: string,
  body: CreateProjectContributionBody,
) {
  const id = newId();
  await saveChildFinanceDoc(ctx.churchId, 'project_contributions', {
    id,
    churchId: ctx.churchId,
    projectId,
    personId: body.personId ?? null,
    commitmentId: body.commitmentId ?? null,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    contributedOn: body.contributedOn,
    status: 'pending',
    paymentReference: body.paymentReference ?? null,
    paymentMethod: body.paymentMethod ?? null,
    recordedByUserId: ctx.actor.userAccountId,
    journalId: null,
    ...auditStamp(ctx),
  });
  return id;
}
export async function getProjectContributionTwigga(churchId: string, id: string) {
  return getChildFinanceDoc(churchId, 'project_contributions', id);
}
export async function getProjectContributionInChurchTwigga(ctx: Ctx, id: string) {
  const row = await getChildFinanceDoc(ctx.churchId, 'project_contributions', id);
  if (!row) return null;
  if (row.churchId && String(row.churchId) !== ctx.churchId) return null;
  const project = await getChurchFinanceDoc(ctx, 'projects', String(row.projectId));
  if (!project) return null;
  return row;
}
export async function markProjectContributionPostedTwigga(
  ctx: Ctx,
  id: string,
  journalId: string,
  commitmentId: string | null,
) {
  await patchChildFinanceDoc(ctx.churchId, 'project_contributions', id, {
    status: 'posted',
    journalId,
    ...(commitmentId ? { commitmentId } : {}),
    verifiedByUserId: ctx.actor.userAccountId,
    verifiedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
}
export async function markProjectContributionRejectedTwigga(
  ctx: Ctx,
  id: string,
  reason: string,
) {
  await patchChildFinanceDoc(ctx.churchId, 'project_contributions', id, {
    status: 'rejected',
    rejectedReason: reason,
    verifiedByUserId: ctx.actor.userAccountId,
    verifiedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  });
}
export async function linkProjectContributionCommitmentTwigga(
  ctx: Ctx,
  id: string,
  commitmentId: string,
) {
  await patchChildFinanceDoc(ctx.churchId, 'project_contributions', id, {
    commitmentId,
    updatedBy: ctx.actor.userAccountId,
  });
}
export async function insertProjectInterestTwigga(
  ctx: Ctx,
  projectId: string,
  personId: string,
  body: ExpressProjectInterestBody,
) {
  const id = newId();
  await saveChildFinanceDoc(ctx.churchId, 'project_interest_requests', {
    id,
    churchId: ctx.churchId,
    projectId,
    personId,
    note: body.note ?? null,
    status: 'pending',
    ...auditStamp(ctx),
  });
  return id;
}
export async function getProjectInterestTwigga(ctx: Ctx, id: string) {
  const row = await getChildFinanceDoc(ctx.churchId, 'project_interest_requests', id);
  if (!row) return null;
  const project = await getChurchFinanceDoc(ctx, 'projects', String(row.projectId));
  if (!project) return null;
  return { ...row, churchId: ctx.churchId };
}
export async function listProjectInterestsTwigga(churchId: string, projectId: string,
  status = 'pending',) {
  return sortBy(
    (await listChildFinanceDocs(churchId, 'project_interest_requests')).filter(
      (r) => String(r.projectId) === projectId && r.status === status,
    ),
    'createdAt',
    'desc',
  );
}
export async function findPendingProjectInterestTwigga(churchId: string, projectId: string,
  personId: string,) {
  return (
    (await listChildFinanceDocs(churchId, 'project_interest_requests')).find(
      (r) =>
        String(r.projectId) === projectId &&
        String(r.personId) === personId &&
        r.status === 'pending',
    ) ?? null
  );
}
export async function decideProjectInterestRowTwigga(
  ctx: Ctx,
  id: string,
  status: 'accepted' | 'declined',
  decisionNote: string | undefined,
  resultingAssignmentId?: string,
) {
  await patchChildFinanceDoc(ctx.churchId, 'project_interest_requests', id, {
    status,
    decisionNote: decisionNote ?? null,
    decidedByUserId: ctx.actor.userAccountId,
    decidedAt: new Date().toISOString(),
    resultingAssignmentId: resultingAssignmentId ?? null,
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function listAccountTransfersTwigga(
  ctx: Ctx,
  query: ListAccountTransfersQuery,
) {
  let rows = await listChurchFinanceDocs(ctx, 'account_transfers');
  if (query.status) rows = rows.filter((r) => r.status === query.status);
  return rows
    .sort((a, b) => {
      const date = String(b.transferDate).localeCompare(String(a.transferDate));
      if (date !== 0) return date;
      return String(b.createdAt).localeCompare(String(a.createdAt));
    })
    .slice(0, query.limit);
}
export async function getAccountTransferTwigga(ctx: Ctx, id: string) {
  return getChurchFinanceDoc(ctx, 'account_transfers', id);
}
export async function insertAccountTransferTwigga(
  ctx: Ctx,
  body: CreateAccountTransferBody,
  journalId: string,
) {
  const id = newId();
  await saveChurchFinanceDoc(ctx, 'account_transfers', {
    id,
    churchId: ctx.churchId,
    fromFinancialAccountId: body.fromFinancialAccountId,
    toFinancialAccountId: body.toFinancialAccountId,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    transferDate: body.transferDate,
    memo: body.memo ?? null,
    reference: body.reference ?? null,
    journalId,
    status: 'posted',
    ...auditStamp(ctx),
  });
  return id;
}

export async function listAccountReconciliationsTwigga(
  ctx: Ctx,
  query: ListAccountReconciliationsQuery,
) {
  let rows = await listChurchFinanceDocs(ctx, 'account_reconciliations');
  if (query.financialAccountId) {
    rows = rows.filter(
      (r) => String(r.financialAccountId) === query.financialAccountId,
    );
  }
  if (query.status) rows = rows.filter((r) => r.status === query.status);
  return rows
    .sort((a, b) => {
      const date = String(b.statementDate).localeCompare(String(a.statementDate));
      if (date !== 0) return date;
      return String(b.createdAt).localeCompare(String(a.createdAt));
    })
    .slice(0, query.limit);
}
export async function getAccountReconciliationTwigga(ctx: Ctx, id: string) {
  return getChurchFinanceDoc(ctx, 'account_reconciliations', id);
}
export async function findOpenAccountReconciliationTwigga(
  ctx: Ctx,
  financialAccountId: string,
) {
  return (
    (await listChurchFinanceDocs(ctx, 'account_reconciliations')).find(
      (r) =>
        String(r.financialAccountId) === financialAccountId && r.status === 'open',
    ) ?? null
  );
}
export async function findLatestCompletedReconciliationTwigga(
  ctx: Ctx,
  financialAccountId: string,
) {
  const rows = (await listChurchFinanceDocs(ctx, 'account_reconciliations')).filter(
    (r) =>
      String(r.financialAccountId) === financialAccountId &&
      r.status === 'completed',
  );
  return (
    rows.sort((a, b) => {
      const date = String(b.statementDate).localeCompare(String(a.statementDate));
      if (date !== 0) return date;
      return String(b.completedAt).localeCompare(String(a.completedAt));
    })[0] ?? null
  );
}
export async function insertAccountReconciliationTwigga(
  ctx: Ctx,
  body: CreateAccountReconciliationBody,
  beginningBalanceMinor: number,
  currency: string,
) {
  const id = newId();
  await saveChurchFinanceDoc(ctx, 'account_reconciliations', {
    id,
    churchId: ctx.churchId,
    financialAccountId: body.financialAccountId,
    statementDate: body.statementDate,
    statementBalanceMinor: body.statementBalanceMinor,
    beginningBalanceMinor,
    currency,
    status: 'open',
    note: body.note ?? null,
    clearedLineIds: [],
    ...auditStamp(ctx),
  });
  return id;
}
export async function markReconciliationCompletedTwigga(ctx: Ctx, id: string) {
  await patchChurchFinanceDoc(ctx, 'account_reconciliations', id, {
    status: 'completed',
    completedAt: new Date().toISOString(),
    completedBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
}
export async function markReconciliationCancelledTwigga(ctx: Ctx, id: string) {
  await patchChurchFinanceDoc(ctx, 'account_reconciliations', id, {
    status: 'cancelled',
    updatedBy: ctx.actor.userAccountId,
  });
}
export async function listClearedJournalLineIdsTwigga(churchId: string, reconciliationId: string) {
  const rows = await listChildFinanceDocs(churchId, 'account_reconciliation_clears');
  const indexed = await getChildFinanceDoc(churchId, 'account_reconciliation_clears',
    reconciliationId,
  );
  if (indexed && Array.isArray(indexed.journalLineIds)) {
    return indexed.journalLineIds.filter((id): id is string => typeof id === 'string');
  }
  return rows
    .filter((r) => String(r.reconciliationId) === reconciliationId)
    .map((r) => String(r.journalLineId));
}
export async function replaceReconciliationClearsTwigga(
  ctx: Ctx,
  reconciliationId: string,
  journalLineIds: string[],
) {
  await saveChildFinanceDoc(ctx.churchId, 'account_reconciliation_clears', {
    id: reconciliationId,
    churchId: ctx.churchId,
    reconciliationId,
    journalLineIds,
    deletedAt: null,
    createdAt: new Date().toISOString(),
    createdBy: ctx.actor.userAccountId,
  });
}
export async function deleteReconciliationClearsTwigga(churchId: string, reconciliationId: string) {
  const current = await getChildFinanceDoc(churchId, 'account_reconciliation_clears',
    reconciliationId,
  );
  if (!current) return;
  await saveChildFinanceDoc(churchId, 'account_reconciliation_clears', {
    ...current,
    journalLineIds: [],
    deletedAt: new Date().toISOString(),
  });
}

async function allJournalLines(ctx: Ctx) {
  const journals = await listChurchFinanceDocs(ctx, 'journals');
  const out: Array<Record<string, unknown> & { journal: Record<string, unknown> }> = [];
  for (const journal of journals) {
    for (const line of linesOf(journal)) {
      out.push({ ...line, journal });
    }
  }
  return out;
}

export async function sumClearedNetMinorTwigga(
  ctx: Ctx,
  reconciliationId: string,
) {
  const ids = await listClearedJournalLineIdsTwigga(ctx.churchId, reconciliationId);
  if (ids.length === 0) return 0;
  const wanted = new Set(ids);
  const lines = await listChildFinanceDocs(ctx.churchId, 'journal_index');
  let net = 0;
  for (const indexed of lines) {
    const embedded = Array.isArray(indexed.lines) ? indexed.lines : [];
    for (const line of embedded) {
      if (!line || typeof line !== 'object') continue;
      const row = line as Record<string, unknown>;
      if (!wanted.has(String(row.id))) continue;
      net += Number(row.debitMinor ?? 0) - Number(row.creditMinor ?? 0);
    }
  }
  return net;
}

export async function listReconcilableJournalLinesTwigga(
  ctx: Ctx,
  ledgerAccountId: string,
  statementDate: string,
  currentReconciliationId: string,
) {
  const reconciliations = await listChurchFinanceDocs(ctx, 'account_reconciliations');
  const completedIds = new Set(
    reconciliations.filter((r) => r.status === 'completed').map((r) => String(r.id)),
  );
  const clearedElsewhere = new Set<string>();
  for (const reconId of completedIds) {
    for (const lineId of await listClearedJournalLineIdsTwigga(ctx.churchId, reconId)) {
      clearedElsewhere.add(lineId);
    }
  }
  const currentCleared = new Set(
    await listClearedJournalLineIdsTwigga(ctx.churchId, currentReconciliationId),
  );
  const journals = await listChurchFinanceDocs(ctx, 'journals');
  const out = [];
  for (const journal of journals) {
    if (journal.status !== 'posted') continue;
    if (String(journal.journalDate) > statementDate) continue;
    for (const line of linesOf(journal)) {
      if (String(line.accountId) !== ledgerAccountId) continue;
      if (clearedElsewhere.has(String(line.id))) continue;
      out.push({
        id: String(line.id),
        journalId: String(journal.id),
        entryNumber: String(journal.entryNumber),
        journalDate: String(journal.journalDate),
        debitMinor: Number(line.debitMinor ?? 0),
        creditMinor: Number(line.creditMinor ?? 0),
        currency: String(line.currency ?? 'TZS'),
        memo: line.memo != null ? String(line.memo) : null,
        journalMemo: journal.memo != null ? String(journal.memo) : null,
        cleared: currentCleared.has(String(line.id)),
      });
    }
  }
  return out
    .sort((a, b) => {
      const date = a.journalDate.localeCompare(b.journalDate);
      if (date !== 0) return date;
      const entry = a.entryNumber.localeCompare(b.entryNumber);
      if (entry !== 0) return entry;
      return a.id.localeCompare(b.id);
    })
    .slice(0, 500);
}

export async function assertJournalLinesBelongToLedgerTwigga(
  ctx: Ctx,
  ledgerAccountId: string,
  journalLineIds: string[],
  statementDate: string,
) {
  if (journalLineIds.length === 0) return;
  const found = new Set<string>();
  const journals = await listChurchFinanceDocs(ctx, 'journals');
  for (const journal of journals) {
    if (journal.status !== 'posted') continue;
    if (String(journal.journalDate) > statementDate) continue;
    for (const line of linesOf(journal)) {
      if (String(line.accountId) !== ledgerAccountId) continue;
      found.add(String(line.id));
    }
  }
  for (const id of journalLineIds) {
    if (!found.has(id)) throw new Error(`INVALID_LINE:${id}`);
  }
}

export { allJournalLines };
