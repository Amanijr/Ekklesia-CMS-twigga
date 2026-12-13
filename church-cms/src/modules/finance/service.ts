/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { writeAudit } from '@/platform/audit';
import { conflict, forbidden, notFound, validationFailed } from '@/platform/errors';
import { can } from '@/modules/access-control/can';
import { notifyTithePublished } from '@/modules/giving/notify';
import { shouldScopeUnpaidPledgesToActor } from '@/modules/giving/pledge-scope';
import { findPersonIdForUser, getPersonInChurch } from '@/modules/people/repository';
import { getMediaAsset } from '@/modules/media';
import { journalLinesBalance } from './journal-math';
import { getUnitById } from '@/modules/organisation/repository';
import {
  pledgeStatusFromApplied,
  toAccountResponse, toAccountReconciliationResponse, toAccountTransferResponse,
  toFinanceCategoryResponse, toFinancialAccountResponse, toFinancialYearResponse, toFundResponse,
  toJournalResponse, toMemberGiftResponse, toOfferingResponse, toPledgeApplicationResponse,
  toPledgeResponse, toProjectAssignmentResponse, toProjectCommitmentResponse,
  toProjectContributionResponse, toProjectInterestResponse, toProjectResponse,
} from './mappers';
import {
  assertRestrictedFundChangeAllowed,
  resolveDefaultUnrestrictedFund,
} from './fund-guards';
import { assertProjectPolicyAllowed } from './project-policy';
import {
  allocateContributionToCommitment,
  postProjectContributionJournal,
  refreshCommitmentStatus,
  resolveProjectPostingAccounts,
} from './project-posting';
import {
  assertCanAssignProjects, assertCanDraftJournals, assertCanExpressProjectInterest,
  assertCanFollowUpPledges, assertCanPostJournals, assertCanReadAccounts, assertCanReadFunds,
  assertCanReadJournals, assertCanReadOfferings, assertCanReadPledges, assertCanReadProjects,
  assertCanReadReconciliations, assertCanReadTransfers, assertCanRecordProjectPayment,
  assertCanReverseJournals, assertCanVerifyOfferings, assertCanWriteAccounts,
  assertCanWriteFunds, assertCanWriteOfferings, assertCanWritePeriods, assertCanWritePledges,
  assertCanWriteProjects, assertCanWriteReconciliations, assertCanWriteTransfers,
} from './policies';
import {
  getChurchSettings,
  upsertChurchSettings,
} from '@/modules/churches/repository';
import {
  resolveChurchSettings,
  validateChurchSettingsDocument,
} from '@/modules/churches/settings-schema';
import type {
  CreateAccountBody, CreateAccountReconciliationBody, CreateAccountTransferBody,
  CreateFinanceCategoryBody, CreateFinancialAccountBody, CreateFinancialYearBody, CreateFundBody,
  CreateJournalBody, CreateOfferingBody, CreatePledgeApplicationBody, CreatePledgeBody,
  CreatePledgeFollowUpBody, CreateProjectAssignmentBody, CreateProjectBody,
  CloseProjectBody, CreateProjectCommitmentBody, CreateProjectContributionBody,
  DecideProjectContributionBody, DecideProjectInterestBody, ExpressProjectInterestBody,
  FinanceOverviewQuery, ListAccountReconciliationsQuery, ListAccountTransfersQuery,
  ListFinanceCategoriesQuery, ListFinancialAccountsQuery, ListJournalsQuery, ListMyGiftsQuery,
  ListOfferingsQuery, ListProjectsQuery, ListUnpaidPledgesQuery, OfferingSummaryQuery,
  RejectOfferingBody, SetReconciliationClearsBody, UpdateAccountBody, UpdateApprovalCapsBody,
  UpdateFinanceCategoryBody, UpdateFinancialAccountBody, UpdateFundBody, UpdateOfferingBody,
  UpdateProjectBody, VerifyOfferingBody,
} from './schemas';
import { countOpenExpensesForProject, insertApprovalRequest } from '@/modules/governance/repository';
import {
  approverPermissionsForSubject,
  emitWorkflowNotifications,
  findUsersWithAnyPermission,
  resolveChurchUserNames,
} from '@/modules/governance/workflow-notifications';
import * as repo from './repository';

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: string }).code === '23505';
}

export async function listFunds(ctx: Ctx) {
  assertCanReadFunds(ctx);
  return { data: (await repo.listFunds(getDb(), ctx)).map(toFundResponse) };
}
export async function getFund(ctx: Ctx, id: string) {
  assertCanReadFunds(ctx);
  const row = await repo.getFund(getDb(), ctx, id);
  if (!row) throw notFound();
  return toFundResponse(row);
}
export async function createFund(ctx: Ctx, body: CreateFundBody) {
  assertCanWriteFunds(ctx);
  try {
    const id = await repo.insertFund(getDb(), ctx, body);
    await writeAudit(getDb(), ctx, { action: 'finance.fund.created', entityType: 'fund', entityId: id });
    return getFund(ctx, id);
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('Fund code already exists.');
    throw e;
  }
}
export async function updateFund(ctx: Ctx, id: string, body: UpdateFundBody) {
  assertCanWriteFunds(ctx);
  const db = getDb();
  const existing = await repo.getFund(db, ctx, id);
  if (!existing) throw notFound();
  await repo.updateFund(db, ctx, id, body);
  await writeAudit(db, ctx, { action: 'finance.fund.updated', entityType: 'fund', entityId: id });
  return getFund(ctx, id);
}

export async function listAccounts(ctx: Ctx) {
  assertCanReadAccounts(ctx);
  return { data: (await repo.listAccounts(getDb(), ctx)).map(toAccountResponse) };
}
export async function createAccount(ctx: Ctx, body: CreateAccountBody) {
  assertCanWriteAccounts(ctx);
  const db = getDb();
  if (body.parentId) {
    const parent = await repo.getAccount(db, ctx, body.parentId);
    if (!parent) throw notFound();
  }
  try {
    const id = await repo.insertAccount(db, ctx, body);
    await writeAudit(db, ctx, { action: 'finance.account.created', entityType: 'account', entityId: id });
    const row = await repo.getAccount(db, ctx, id);
    if (!row) throw notFound();
    return toAccountResponse(row);
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('Account code already exists.');
    throw e;
  }
}
export async function updateAccount(ctx: Ctx, id: string, body: UpdateAccountBody) {
  assertCanWriteAccounts(ctx);
  const db = getDb();
  const existing = await repo.getAccount(db, ctx, id);
  if (!existing) throw notFound();
  if (body.parentId) {
    const parent = await repo.getAccount(db, ctx, body.parentId);
    if (!parent) throw notFound();
  }
  await repo.updateAccount(db, ctx, id, body);
  await writeAudit(db, ctx, { action: 'finance.account.updated', entityType: 'account', entityId: id });
  const row = await repo.getAccount(db, ctx, id);
  if (!row) throw notFound();
  return toAccountResponse(row);
}

export async function listFinancialAccounts(ctx: Ctx, query: ListFinancialAccountsQuery = { limit: 100 }) {
  assertCanReadAccounts(ctx);
  const db = getDb();
  const rows = await repo.listFinancialAccounts(db, ctx, query);
  const balances = await repo.accountBalancesFromPosted(
    db,
    ctx,
    rows.map((r: any) => r.ledgerAccountId),
  );
  return {
    data: rows.map((r: any) =>
      toFinancialAccountResponse(r, balances.get(r.ledgerAccountId) ?? 0),
    ),
  };
}
export async function getFinancialAccount(ctx: Ctx, id: string) {
  assertCanReadAccounts(ctx);
  const row = await repo.getFinancialAccount(getDb(), ctx, id);
  if (!row) throw notFound();
  return toFinancialAccountResponse(row);
}
export async function createFinancialAccount(ctx: Ctx, body: CreateFinancialAccountBody) {
  assertCanWriteAccounts(ctx);
  const db = getDb();
  const ledger = await repo.getAccount(db, ctx, body.ledgerAccountId);
  if (!ledger) throw notFound();
  if (ledger.accountType !== 'asset') {
    throw validationFailed([
      {
        field: 'ledgerAccountId',
        code: 'invalid',
        message: 'Financial accounts must link to an asset chart-of-accounts account',
      },
    ]);
  }
  try {
    const id = await repo.insertFinancialAccount(db, ctx, body);
    await writeAudit(db, ctx, {
      action: 'finance.financial_account.created',
      entityType: 'financial_account',
      entityId: id,
    });
    return getFinancialAccount(ctx, id);
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('Financial account code already exists.');
    throw e;
  }
}
export async function updateFinancialAccount(ctx: Ctx, id: string, body: UpdateFinancialAccountBody) {
  assertCanWriteAccounts(ctx);
  const db = getDb();
  const existing = await repo.getFinancialAccount(db, ctx, id);
  if (!existing) throw notFound();
  if (body.ledgerAccountId) {
    const ledger = await repo.getAccount(db, ctx, body.ledgerAccountId);
    if (!ledger) throw notFound();
    if (ledger.accountType !== 'asset') {
      throw validationFailed([
        {
          field: 'ledgerAccountId',
          code: 'invalid',
          message: 'Financial accounts must link to an asset chart-of-accounts account',
        },
      ]);
    }
  }
  await repo.updateFinancialAccount(db, ctx, id, body);
  await writeAudit(db, ctx, {
    action: 'finance.financial_account.updated',
    entityType: 'financial_account',
    entityId: id,
  });
  return getFinancialAccount(ctx, id);
}

export async function listFinanceCategories(ctx: Ctx, query: ListFinanceCategoriesQuery = { limit: 100 }) {
  assertCanReadAccounts(ctx);
  const rows = await repo.listFinanceCategories(getDb(), ctx, query);
  return { data: rows.map(toFinanceCategoryResponse) };
}
export async function getFinanceCategory(ctx: Ctx, id: string) {
  assertCanReadAccounts(ctx);
  const row = await repo.getFinanceCategory(getDb(), ctx, id);
  if (!row) throw notFound();
  return toFinanceCategoryResponse(row);
}
export async function createFinanceCategory(ctx: Ctx, body: CreateFinanceCategoryBody) {
  assertCanWriteAccounts(ctx);
  const db = getDb();
  const account = await repo.getAccount(db, ctx, body.defaultAccountId);
  if (!account) throw notFound();
  if (body.kind === 'income' && account.accountType !== 'income') {
    throw validationFailed([
      {
        field: 'defaultAccountId',
        code: 'invalid',
        message: 'Income categories must map to an income account',
      },
    ]);
  }
  if (body.kind === 'expense' && account.accountType !== 'expense') {
    throw validationFailed([
      {
        field: 'defaultAccountId',
        code: 'invalid',
        message: 'Expense categories must map to an expense account',
      },
    ]);
  }
  if (body.defaultFundId) {
    const fund = await repo.getFund(db, ctx, body.defaultFundId);
    if (!fund) throw notFound();
  }
  try {
    const id = await repo.insertFinanceCategory(db, ctx, body);
    await writeAudit(db, ctx, {
      action: 'finance.category.created',
      entityType: 'finance_category',
      entityId: id,
    });
    return getFinanceCategory(ctx, id);
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('Category code already exists for this kind.');
    throw e;
  }
}
export async function updateFinanceCategory(ctx: Ctx, id: string, body: UpdateFinanceCategoryBody) {
  assertCanWriteAccounts(ctx);
  const db = getDb();
  const existing = await repo.getFinanceCategory(db, ctx, id);
  if (!existing) throw notFound();
  if (body.defaultAccountId) {
    const account = await repo.getAccount(db, ctx, body.defaultAccountId);
    if (!account) throw notFound();
    const kind = existing.kind;
    if (kind === 'income' && account.accountType !== 'income') {
      throw validationFailed([
        {
          field: 'defaultAccountId',
          code: 'invalid',
          message: 'Income categories must map to an income account',
        },
      ]);
    }
    if (kind === 'expense' && account.accountType !== 'expense') {
      throw validationFailed([
        {
          field: 'defaultAccountId',
          code: 'invalid',
          message: 'Expense categories must map to an expense account',
        },
      ]);
    }
  }
  if (body.defaultFundId) {
    const fund = await repo.getFund(db, ctx, body.defaultFundId);
    if (!fund) throw notFound();
  }
  await repo.updateFinanceCategory(db, ctx, id, body);
  await writeAudit(db, ctx, {
    action: 'finance.category.updated',
    entityType: 'finance_category',
    entityId: id,
  });
  return getFinanceCategory(ctx, id);
}

/**
 * Opt-in CrossLife-style makeup: funds, CoA shells, financial accounts, categories.
 * Creates missing codes only — never invents journal balances.
 */
export async function seedFinanceMakeup(ctx: Ctx) {
  assertCanWriteAccounts(ctx);
  assertCanWriteFunds(ctx);
  const db = getDb();
  const created: string[] = [];

  async function ensureFund(code: string, name: string, fundType: 'unrestricted' | 'restricted' | 'designated') {
    const existing = (await repo.listFunds(db, ctx)).find((f: any) => f.code === code);
    if (existing) return existing.id;
    const id = await repo.insertFund(db, ctx, { code, name, fundType });
    created.push(`fund:${code}`);
    return id;
  }
  async function ensureAccount(
    code: string,
    name: string,
    accountType: 'asset' | 'liability' | 'equity' | 'income' | 'expense',
  ) {
    const existing = (await repo.listAccounts(db, ctx)).find((a: any) => a.code === code);
    if (existing) return existing.id;
    const id = await repo.insertAccount(db, ctx, { code, name, accountType });
    created.push(`account:${code}`);
    return id;
  }

  const generalFundId = await ensureFund('GENERAL', 'General Fund', 'unrestricted');
  await ensureFund('BUILDING', 'Building Fund', 'restricted');
  await ensureFund('MISSIONS', 'Missions Fund', 'designated');

  const cashId = await ensureAccount('1000', 'Cash on hand', 'asset');
  const bankId = await ensureAccount('1100', 'Bank current account', 'asset');
  const momoId = await ensureAccount('1200', 'Mobile money float', 'asset');
  const titheIncomeId = await ensureAccount('4000', 'Tithe income', 'income');
  const offeringIncomeId = await ensureAccount('4100', 'Offering income', 'income');
  const donationIncomeId = await ensureAccount('4200', 'Donation income', 'income');
  const utilitiesExpId = await ensureAccount('5000', 'Utilities expense', 'expense');
  const ministryExpId = await ensureAccount('5100', 'Ministry expense', 'expense');
  const aidExpId = await ensureAccount('5200', 'Benevolence / aid expense', 'expense');

  async function ensureFa(code: string, name: string, kind: 'bank' | 'cash' | 'mobile_money', ledgerAccountId: string) {
    const existing = (await repo.listFinancialAccounts(db, ctx, { limit: 200 })).find((f: any) => f.code === code);
    if (existing) return existing.id;
    const id = await repo.insertFinancialAccount(db, ctx, {
      code,
      name,
      kind,
      ledgerAccountId,
      currency: 'TZS',
    });
    created.push(`financial_account:${code}`);
    return id;
  }
  await ensureFa('CASH', 'Petty cash', 'cash', cashId);
  await ensureFa('BANK', 'Main bank', 'bank', bankId);
  await ensureFa('MOMO', 'Mobile money', 'mobile_money', momoId);

  async function ensureCat(
    kind: 'income' | 'expense',
    code: string,
    name: string,
    defaultAccountId: string,
    defaultFundId?: string,
  ) {
    const existing = (await repo.listFinanceCategories(db, ctx, { limit: 200, kind })).find(
      (c: any) => c.code === code,
    );
    if (existing) return existing.id;
    const id = await repo.insertFinanceCategory(db, ctx, {
      kind,
      code,
      name,
      defaultAccountId,
      defaultFundId,
    });
    created.push(`category:${kind}:${code}`);
    return id;
  }
  await ensureCat('income', 'TITHE', 'Tithes', titheIncomeId, generalFundId);
  await ensureCat('income', 'OFFERING', 'Offerings', offeringIncomeId, generalFundId);
  await ensureCat('income', 'DONATION', 'Donations', donationIncomeId, generalFundId);
  await ensureCat(
    'income',
    'PARTNERSHIP',
    'Ministry partnerships',
    donationIncomeId,
    generalFundId,
  );
  await ensureCat(
    'income',
    'PROJECT',
    'Project contributions',
    donationIncomeId,
    generalFundId,
  );
  await ensureCat('expense', 'UTILITIES', 'Utilities', utilitiesExpId, generalFundId);
  await ensureCat('expense', 'MINISTRY', 'Ministry costs', ministryExpId, generalFundId);
  await ensureCat('expense', 'AID', 'Financial aid', aidExpId, generalFundId);

  await writeAudit(db, ctx, {
    action: 'finance.makeup.seeded',
    entityType: 'church',
    entityId: ctx.churchId,
    metadata: { created },
  });

  return {
    created,
    funds: (await repo.listFunds(db, ctx)).map(toFundResponse),
    accounts: (await repo.listAccounts(db, ctx)).map(toAccountResponse),
    financialAccounts: (await repo.listFinancialAccounts(db, ctx, { limit: 200 })).map((r: any) =>
      toFinancialAccountResponse(r),
    ),
    categories: (await repo.listFinanceCategories(db, ctx, { limit: 200 })).map(toFinanceCategoryResponse),
  };
}

/** Posted-journal overview for the finance dashboard. */
export async function getFinanceOverview(ctx: Ctx, query: FinanceOverviewQuery = {}) {
  if (
    !can(ctx, 'funds:read') &&
    !can(ctx, 'finance_reports:read') &&
    !can(ctx, 'accounts:read') &&
    !can(ctx, 'offerings:read') &&
    !can(ctx, 'offerings:write') &&
    !can(ctx, 'offerings:verify')
  ) {
    throw forbidden();
  }
  const db = getDb();
  const now = new Date();
  const to = query.to ?? now.toISOString().slice(0, 10);
  const fromDefault = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const from = query.from ?? fromDefault;

  const flow = await repo.postedIncomeExpense(db, ctx, from, to);
  const fas = await repo.listFinancialAccounts(db, ctx, { status: 'active', limit: 100 });
  const balances = await repo.accountBalancesFromPosted(
    db,
    ctx,
    fas.map((f: any) => f.ledgerAccountId),
  );
  const financialAccounts = fas.map((f: any) =>
    toFinancialAccountResponse(f, balances.get(f.ledgerAccountId) ?? 0),
  );
  const cashPositionMinor = financialAccounts.reduce((s: any, f: any) => s + (f.balanceMinor ?? 0), 0);
  const funds = (await repo.listFunds(db, ctx)).map(toFundResponse);
  const unpaid = await repo.listUnpaidPledges(db, ctx, { limit: 50 });
  const unpaidWithApplied = await Promise.all(
    unpaid.map(async (p: any) => {
      const applied = await repo.sumPledgeApplications(db, ctx, p.id);
      return toPledgeResponse(p, applied);
    }),
  );

  return {
    from,
    to,
    currency: flow.currency,
    postedIncomeMinor: flow.incomeMinor,
    postedExpenseMinor: flow.expenseMinor,
    netMinor: flow.incomeMinor - flow.expenseMinor,
    cashPositionMinor,
    financialAccounts,
    funds,
    unpaidPledges: unpaidWithApplied,
  };
}

export async function listFinancialYears(ctx: Ctx) {
  assertCanReadFunds(ctx);
  return { data: (await repo.listFinancialYears(getDb(), ctx)).map(toFinancialYearResponse) };
}
export async function createFinancialYear(ctx: Ctx, body: CreateFinancialYearBody) {
  assertCanWritePeriods(ctx);
  if (body.endsOn < body.startsOn) {
    throw validationFailed([{ field: 'endsOn', code: 'invalid_range', message: 'endsOn must be on or after startsOn' }]);
  }
  try {
    const id = await repo.insertFinancialYear(getDb(), ctx, body);
    await writeAudit(getDb(), ctx, { action: 'finance.financial_year.created', entityType: 'financial_year', entityId: id });
    const row = await repo.getFinancialYear(getDb(), ctx, id);
    if (!row) throw notFound();
    return toFinancialYearResponse(row);
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('Financial year label already exists.');
    throw e;
  }
}

export async function closeFinancialYear(ctx: Ctx, id: string) {
  assertCanWritePeriods(ctx);
  const db = getDb();
  const year = await repo.getFinancialYear(db, ctx, id);
  if (!year) throw notFound();
  if (year.status === 'closed') {
    throw conflict('Financial year is already closed.');
  }
  const drafts = await repo.countDraftJournalsForYear(db, ctx, id);
  if (drafts > 0) {
    throw conflict('Cannot close financial year while draft journals remain.');
  }
  await repo.closeFinancialYear(db, ctx, id);
  await writeAudit(db, ctx, {
    action: 'finance.financial_year.closed',
    entityType: 'financial_year',
    entityId: id,
  });
  const row = await repo.getFinancialYear(db, ctx, id);
  if (!row) throw notFound();
  return toFinancialYearResponse(row);
}

function canSeeOfferingPersonId(ctx: Ctx): boolean {
  return can(ctx, 'people:read_restricted');
}

function mapOffering(
  ctx: Ctx,
  row: Parameters<typeof toOfferingResponse>[0],
  names?: Map<string, string>,
) {
  return toOfferingResponse(row, {
    includePersonId: canSeeOfferingPersonId(ctx),
    recordedByName: row.createdBy ? (names?.get(row.createdBy) ?? null) : null,
    verifiedByName: row.verifiedBy ? (names?.get(row.verifiedBy) ?? null) : null,
    rejectedByName: row.rejectedBy ? (names?.get(row.rejectedBy) ?? null) : null,
  });
}

export async function listOfferings(ctx: Ctx, query: ListOfferingsQuery) {
  assertCanReadOfferings(ctx);
  const db = getDb();
  const rows = await repo.listOfferings(db, ctx, query);
  const userIds: string[] = [];
  for (const r of rows) {
    if (r.createdBy) userIds.push(r.createdBy);
    if (r.verifiedBy) userIds.push(r.verifiedBy);
    if (r.rejectedBy) userIds.push(r.rejectedBy);
  }
  const names = await resolveChurchUserNames(db, ctx.churchId, userIds);
  return {
    data: rows.map((row: any) => mapOffering(ctx, row, names)),
  };
}

export async function getOfferingSummary(ctx: Ctx, query: OfferingSummaryQuery) {
  assertCanReadOfferings(ctx);
  const rows = await repo.offeringDailySummary(getDb(), ctx, query.serviceDate);
  const byCategory = rows.map((r) => ({
    categoryId: r.categoryId,
    status: r.status,
    currency: r.currency,
    count: Number(r.count),
    amountMinor: Number(r.amountMinor),
  }));
  const totals = byCategory.reduce(
    (acc, r) => {
      acc.count += r.count;
      acc.amountMinor += r.amountMinor;
      return acc;
    },
    { count: 0, amountMinor: 0 },
  );
  return {
    serviceDate: query.serviceDate,
    currency: byCategory[0]?.currency ?? 'TZS',
    totals,
    byCategory,
  };
}

export async function createOffering(ctx: Ctx, body: CreateOfferingBody) {
  assertCanWriteOfferings(ctx);
  if (body.post) {
    throw validationFailed([
      {
        field: 'post',
        code: 'forbidden',
        message: 'Instant post is disabled. Record → verify → post.',
      },
    ]);
  }
  const db = getDb();
  let incomeAccountId = body.incomeAccountId;
  let depositAccountId = body.depositAccountId;
  let fundId = body.fundId;

  if (body.categoryId) {
    const cat = await repo.getFinanceCategory(db, ctx, body.categoryId);
    if (!cat || cat.kind !== 'income') throw notFound();
    if (!incomeAccountId) incomeAccountId = cat.defaultAccountId;
    if (!fundId && cat.defaultFundId) fundId = cat.defaultFundId;
  }
  if (body.financialAccountId) {
    const fa = await repo.getFinancialAccount(db, ctx, body.financialAccountId);
    if (!fa) throw notFound();
    if (!depositAccountId) depositAccountId = fa.ledgerAccountId;
  }

  if (fundId) {
    const fund = await repo.getFund(db, ctx, fundId);
    if (!fund) throw notFound();
  }
  if (incomeAccountId) {
    const account = await repo.getAccount(db, ctx, incomeAccountId);
    if (!account) throw notFound();
  }
  if (depositAccountId) {
    const account = await repo.getAccount(db, ctx, depositAccountId);
    if (!account) throw notFound();
  }
  if (body.personId) {
    if (!can(ctx, 'people:read')) {
      throw forbidden('people:read is required to attribute income to a person.');
    }
    const person = await getPersonInChurch(db, ctx, body.personId);
    if (!person) throw notFound();
  }

  const resolved: CreateOfferingBody = {
    ...body,
    incomeAccountId,
    depositAccountId,
    fundId,
  };
  const id = await repo.insertOffering(db, ctx, resolved);
  await writeAudit(db, ctx, {
    action: 'finance.offering.created',
    entityType: 'offering',
    entityId: id,
    metadata: {
      attributed: Boolean(body.personId),
      categoryId: body.categoryId ?? null,
      paymentMethod: body.paymentMethod ?? null,
    },
  });
  const row = await repo.getOffering(db, ctx, id);
  if (!row) throw notFound();
  void (async () => {
    const verifiers = await findUsersWithAnyPermission(
      db,
      ctx.churchId,
      ['offerings:verify'],
      [ctx.actor.userAccountId],
    );
    await emitWorkflowNotifications({
      ctx,
      recipientUserIds: verifiers,
      kind: 'offering_recorded',
      tone: 'warning',
      title: `Offering awaiting verification (${row.serviceDate})`,
      body: row.reference
        ? `${row.paymentMethod ?? 'income'} · Ref ${row.reference}`
        : 'Recorded income is ready for steward verification.',
      href: '/admin/finance/offerings',
      subjectType: 'offering',
      subjectId: id,
      sms: { type: 'review_needed', kindLabel: 'offering verification' },
    });
  })();
  return mapOffering(ctx, row);
}

export async function updateOffering(
  ctx: Ctx,
  offeringId: string,
  body: UpdateOfferingBody,
) {
  assertCanWriteOfferings(ctx);
  const db = getDb();
  const existing = await repo.getOffering(db, ctx, offeringId);
  if (!existing) throw notFound();
  if (existing.status !== 'recorded' && existing.status !== 'rejected') {
    throw conflict('Only recorded or rejected offerings can be edited.');
  }

  let incomeAccountId = body.incomeAccountId;
  let depositAccountId = body.depositAccountId;
  let fundId = body.fundId;

  if (body.categoryId) {
    const cat = await repo.getFinanceCategory(db, ctx, body.categoryId);
    if (!cat || cat.kind !== 'income') throw notFound();
    if (incomeAccountId === undefined) incomeAccountId = cat.defaultAccountId;
    if (fundId === undefined && cat.defaultFundId) fundId = cat.defaultFundId;
  }
  if (body.financialAccountId) {
    const fa = await repo.getFinancialAccount(db, ctx, body.financialAccountId);
    if (!fa) throw notFound();
    if (depositAccountId === undefined) depositAccountId = fa.ledgerAccountId;
  }

  const wasRejected = existing.status === 'rejected';
  await repo.updateOffering(db, ctx, offeringId, {
    ...body,
    ...(incomeAccountId !== undefined ? { incomeAccountId } : {}),
    ...(depositAccountId !== undefined ? { depositAccountId } : {}),
    ...(fundId !== undefined ? { fundId } : {}),
    resubmit: wasRejected,
  });

  await writeAudit(db, ctx, {
    action: wasRejected
      ? 'finance.offering.resubmitted'
      : 'finance.offering.updated',
    entityType: 'offering',
    entityId: offeringId,
  });

  const updated = await repo.getOffering(db, ctx, offeringId);
  if (!updated) throw notFound();

  if (wasRejected) {
    void (async () => {
      const verifiers = await findUsersWithAnyPermission(
        db,
        ctx.churchId,
        ['offerings:verify'],
        [ctx.actor.userAccountId],
      );
      await emitWorkflowNotifications({
        ctx,
        recipientUserIds: verifiers,
        kind: 'offering_recorded',
        tone: 'warning',
        title: `Revised offering awaiting verification (${updated.serviceDate})`,
        body: 'Previously returned offering was updated and resubmitted.',
        href: '/admin/finance/offerings',
        subjectType: 'offering',
        subjectId: offeringId,
        sms: { type: 'review_needed', kindLabel: 'offering verification' },
      });
    })();
  }

  return mapOffering(ctx, updated);
}

export async function verifyOffering(
  ctx: Ctx,
  offeringId: string,
  body: VerifyOfferingBody = {},
) {
  assertCanVerifyOfferings(ctx);
  const db = getDb();
  const offering = await repo.getOffering(db, ctx, offeringId);
  if (!offering) throw notFound();
  if (offering.status !== 'recorded') {
    throw conflict('Only recorded income can be verified.');
  }
  if (offering.createdBy && offering.createdBy === ctx.actor.userAccountId) {
    throw forbidden('You cannot verify income you recorded.');
  }
  await repo.markOfferingVerified(db, ctx, offeringId, body.note);
  await writeAudit(db, ctx, {
    action: 'finance.offering.verified',
    entityType: 'offering',
    entityId: offeringId,
    metadata: { note: body.note ?? null },
  });
  if (offering.personId) {
    // Best-effort private member notify — never block verify.
    void notifyTithePublished({
      ctx,
      personId: offering.personId,
      offeringId,
    });
  }
  if (offering.createdBy) {
    void emitWorkflowNotifications({
      ctx,
      recipientUserIds: [offering.createdBy],
      kind: 'offering_verified',
      tone: 'success',
      title: `Offering verified (${offering.serviceDate})`,
      body:
        body.note?.slice(0, 200) ??
        'Steward verified this income entry. Ready to post to the ledger.',
      href: '/admin/finance/offerings',
      subjectType: 'offering',
      subjectId: offeringId,
      sms: {
        type: 'decision',
        kindLabel: 'offering',
        statusLabel: 'verified',
      },
    });
  }
  const row = await repo.getOffering(db, ctx, offeringId);
  if (!row) throw notFound();
  return mapOffering(ctx, row);
}

export async function rejectOffering(
  ctx: Ctx,
  offeringId: string,
  body: RejectOfferingBody,
) {
  assertCanVerifyOfferings(ctx);
  const db = getDb();
  const offering = await repo.getOffering(db, ctx, offeringId);
  if (!offering) throw notFound();
  if (offering.status !== 'recorded') {
    throw conflict('Only recorded income can be rejected.');
  }
  if (offering.createdBy && offering.createdBy === ctx.actor.userAccountId) {
    throw forbidden('You cannot reject income you recorded.');
  }
  await repo.markOfferingRejected(db, ctx, offeringId, body.reason);
  await writeAudit(db, ctx, {
    action: 'finance.offering.rejected',
    entityType: 'offering',
    entityId: offeringId,
    metadata: { reason: body.reason ?? null },
  });
  if (offering.createdBy) {
    void emitWorkflowNotifications({
      ctx,
      recipientUserIds: [offering.createdBy],
      kind: 'offering_rejected',
      tone: 'danger',
      title: `Offering returned (${offering.serviceDate})`,
      body:
        body.reason?.slice(0, 220) ??
        'Steward returned this offering entry. Review and resubmit.',
      href: '/admin/finance/offerings',
      subjectType: 'offering',
      subjectId: offeringId,
      sms: {
        type: 'decision',
        kindLabel: 'offering',
        statusLabel: 'returned',
      },
    });
  }
  const row = await repo.getOffering(db, ctx, offeringId);
  if (!row) throw notFound();
  return mapOffering(ctx, row);
}

/**
 * Post a verified offering to the ledger.
 * Debit deposit (cash/bank), credit income account.
 */
export async function postOffering(ctx: Ctx, offeringId: string) {
  assertCanWriteOfferings(ctx);
  const db = getDb();
  const offering = await repo.getOffering(db, ctx, offeringId);
  if (!offering) throw notFound();
  if (offering.journalId || offering.status === 'posted') {
    return mapOffering(ctx, offering);
  }
  if (offering.status === 'rejected') {
    throw conflict('Rejected income cannot be posted.');
  }
  if (offering.status !== 'verified') {
    throw conflict('Income must be verified before posting to the ledger.');
  }
  if (!offering.incomeAccountId || !offering.depositAccountId) {
    throw validationFailed([
      {
        field: 'incomeAccountId',
        code: 'required',
        message: 'incomeAccountId and depositAccountId are required to post an offering',
      },
    ]);
  }
  if (offering.incomeAccountId === offering.depositAccountId) {
    throw validationFailed([
      {
        field: 'depositAccountId',
        code: 'invalid',
        message: 'depositAccountId must differ from incomeAccountId',
      },
    ]);
  }

  const incomeAccount = await repo.getAccount(db, ctx, offering.incomeAccountId);
  const depositAccount = await repo.getAccount(db, ctx, offering.depositAccountId);
  if (!incomeAccount || !depositAccount) throw notFound();

  const year = await repo.findOpenFinancialYearCovering(db, ctx, offering.serviceDate);
  if (!year) {
    throw conflict('No open financial year covers the offering service date.');
  }

  const entryNumber = `OFF-${offering.id.replace(/-/g, '').slice(0, 12)}`;
  let journalId: string;
  try {
    journalId = await repo.insertJournal(db, ctx, {
      financialYearId: year.id,
      entryNumber,
      journalDate: offering.serviceDate,
      memo: offering.note ?? `Offering ${offering.id}`,
      paymentMethod: offering.paymentMethod ?? undefined,
      lines: [
        {
          accountId: offering.depositAccountId,
          fundId: offering.fundId ?? undefined,
          debitMinor: offering.amountMinor,
          creditMinor: 0,
          currency: offering.currency as 'TZS' | 'USD',
        },
        {
          accountId: offering.incomeAccountId,
          fundId: offering.fundId ?? undefined,
          debitMinor: 0,
          creditMinor: offering.amountMinor,
          currency: offering.currency as 'TZS' | 'USD',
        },
      ],
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw conflict('Offering journal entry already exists.');
    }
    throw e;
  }

  await repo.markJournalPosted(db, ctx, journalId);
  await repo.linkOfferingJournal(db, ctx, offering.id, journalId);
  await writeAudit(db, ctx, {
    action: 'finance.offering.posted',
    entityType: 'offering',
    entityId: offering.id,
    metadata: { journalId },
  });
  const row = await repo.getOffering(db, ctx, offering.id);
  if (!row) throw notFound();
  return mapOffering(ctx, row);
}

/** Member self-view: attributed gifts that are verified or posted. */
export async function listMyGifts(ctx: Ctx, query: ListMyGiftsQuery) {
  const db = getDb();
  const personId =
    ctx.actor.personId ?? (await findPersonIdForUser(db, ctx)) ?? null;
  if (!personId) {
    throw validationFailed([
      {
        field: 'personId',
        code: 'required',
        message: 'No person linked to this account',
      },
    ]);
  }
  const rows = await repo.listMyAttributedOfferings(
    db,
    ctx,
    personId,
    query.limit,
  );
  const mapped = rows.map((r: any) =>
    toMemberGiftResponse(r.offering, {
      code: r.categoryCode,
      name: r.categoryName,
    }),
  );
  const data =
    query.kind === 'tithe'
      ? mapped.filter((g: any) => g.isTithe)
      : query.kind === 'other'
        ? mapped.filter((g: any) => !g.isTithe)
        : mapped;
  return { data };
}

export async function listPledges(ctx: Ctx) {
  assertCanReadPledges(ctx);
  return { data: (await repo.listPledges(getDb(), ctx)).map(toPledgeResponse) };
}
export async function createPledge(ctx: Ctx, body: CreatePledgeBody) {
  assertCanWritePledges(ctx);
  const db = getDb();
  if (!body.personId && !body.householdId) {
    throw validationFailed([{ field: 'personId', code: 'required', message: 'personId or householdId is required' }]);
  }
  if (body.personId) {
    const person = await getPersonInChurch(db, ctx, body.personId);
    if (!person) throw notFound();
  }
  if (body.fundId) {
    const fund = await repo.getFund(db, ctx, body.fundId);
    if (!fund) throw notFound();
  }
  const id = await repo.insertPledge(db, ctx, body);
  await writeAudit(db, ctx, { action: 'finance.pledge.created', entityType: 'pledge', entityId: id });
  const row = await repo.getPledge(db, ctx, id);
  if (!row) throw notFound();
  return toPledgeResponse(row);
}
export async function addPledgeFollowUp(ctx: Ctx, pledgeId: string, body: CreatePledgeFollowUpBody) {
  assertCanFollowUpPledges(ctx);
  const db = getDb();
  const pledge = await repo.getPledge(db, ctx, pledgeId);
  if (!pledge) throw notFound();
  const id = await repo.insertPledgeFollowUp(db, ctx, pledgeId, body.note);
  await writeAudit(db, ctx, { action: 'finance.pledge.follow_up', entityType: 'pledge', entityId: pledgeId, metadata: { followUpId: id } });
  return { id, pledgeId, note: body.note };
}

/** Link a posted journal receipt to a pledge and recompute open/partial/fulfilled. */
export async function applyPledgeReceipt(
  ctx: Ctx,
  pledgeId: string,
  body: CreatePledgeApplicationBody,
) {
  assertCanWritePledges(ctx);
  const db = getDb();
  const pledge = await repo.getPledge(db, ctx, pledgeId);
  if (!pledge) throw notFound();
  if (pledge.status === 'cancelled') {
    throw conflict('Cannot apply receipts to a cancelled pledge.');
  }

  const journal = await repo.getJournal(db, ctx, body.journalId);
  if (!journal) throw notFound();
  if (journal.status !== 'posted') {
    throw conflict('Only posted journals can be linked as pledge receipts.');
  }

  const id = await repo.insertPledgeApplication(db, ctx, pledgeId, body);
  const appliedMinor = await repo.sumPledgeApplications(db, ctx, pledgeId);
  const nextStatus = pledgeStatusFromApplied(
    pledge.amountMinor,
    appliedMinor,
    pledge.status,
  );
  if (nextStatus !== pledge.status) {
    await repo.updatePledgeStatus(db, ctx, pledgeId, nextStatus);
  }

  await writeAudit(db, ctx, {
    action: 'finance.pledge.application',
    entityType: 'pledge',
    entityId: pledgeId,
    metadata: { applicationId: id, journalId: body.journalId, amountMinor: body.amountMinor, status: nextStatus },
  });

  const application = await repo.getPledgeApplication(db, ctx, id);
  if (!application) throw notFound();
  const updated = await repo.getPledge(db, ctx, pledgeId);
  if (!updated) throw notFound();
  return {
    application: toPledgeApplicationResponse(application),
    pledge: toPledgeResponse(updated, appliedMinor),
  };
}

export async function listUnpaidPledges(ctx: Ctx, query: ListUnpaidPledgesQuery) {
  assertCanReadPledges(ctx);
  const db = getDb();
  const scopeToActor = shouldScopeUnpaidPledgesToActor({
    canWrite: can(ctx, 'pledges:write'),
    canFollowUp: can(ctx, 'pledges:follow_up'),
    canReadReports: can(ctx, 'finance_reports:read'),
  });
  let personId: string | undefined;
  if (scopeToActor) {
    personId = (await findPersonIdForUser(db, ctx)) ?? undefined;
    if (!personId) return { data: [] };
  }
  const rows = await repo.listUnpaidPledges(db, ctx, { ...query, personId });
  const data = await Promise.all(
    rows.map(async (row: any) => {
      const appliedMinor = await repo.sumPledgeApplications(db, ctx, row.id);
      return toPledgeResponse(row, appliedMinor);
    }),
  );
  return { data };
}

export async function listJournals(ctx: Ctx, query: ListJournalsQuery) {
  assertCanReadJournals(ctx);
  const db = getDb();
  const rows = await repo.listJournals(db, ctx, query);
  const lines = await repo.listJournalLinesFor(db, ctx, rows.map((r: any) => r.id));
  return {
    data: rows.map((row: any) =>
      toJournalResponse(
        row,
        lines.filter((l: any) => l.journalId === row.id),
      ),
    ),
  };
}

export async function getJournal(ctx: Ctx, id: string) {
  assertCanReadJournals(ctx);
  const db = getDb();
  const row = await repo.getJournal(db, ctx, id);
  if (!row) throw notFound();
  const lines = await repo.listJournalLines(db, ctx, id);
  return toJournalResponse(row, lines);
}
export async function createJournal(ctx: Ctx, body: CreateJournalBody) {
  assertCanDraftJournals(ctx);
  const db = getDb();
  const year = await repo.getFinancialYear(db, ctx, body.financialYearId);
  if (!year) throw notFound();
  for (const line of body.lines) {
    const account = await repo.getAccount(db, ctx, line.accountId);
    if (!account) throw notFound();
    if (line.debitMinor > 0 && line.creditMinor > 0) {
      throw validationFailed([{ field: 'lines', code: 'invalid_line', message: 'A line cannot have both debit and credit' }]);
    }
    if (line.debitMinor === 0 && line.creditMinor === 0) {
      throw validationFailed([{ field: 'lines', code: 'invalid_line', message: 'A line must have debit or credit' }]);
    }
  }
  try {
    const id = await repo.insertJournal(db, ctx, body);
    await writeAudit(db, ctx, { action: 'finance.journal.created', entityType: 'journal', entityId: id });
    return getJournal(ctx, id);
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('Journal entry number already exists.');
    throw e;
  }
}
export async function postJournal(ctx: Ctx, id: string) {
  assertCanPostJournals(ctx);
  const db = getDb();
  const row = await repo.getJournal(db, ctx, id);
  if (!row) throw notFound();
  if (row.status !== 'draft') throw conflict('Only draft journals can be posted.');
  const year = await repo.getFinancialYear(db, ctx, row.financialYearId);
  if (!year) throw notFound();
  if (year.status !== 'open') throw conflict('Cannot post into a closed financial year.');
  const lines = await repo.listJournalLines(db, ctx, id);
  if (!journalLinesBalance(lines)) throw conflict('Journal lines must balance before posting.');
  await repo.markJournalPosted(db, ctx, id);
  await writeAudit(db, ctx, { action: 'finance.journal.posted', entityType: 'journal', entityId: id });
  return getJournal(ctx, id);
}

export async function listAccountTransfers(ctx: Ctx, query: ListAccountTransfersQuery) {
  assertCanReadTransfers(ctx);
  const rows = await repo.listAccountTransfers(getDb(), ctx, query);
  return { data: rows.map(toAccountTransferResponse) };
}

export async function getAccountTransfer(ctx: Ctx, id: string) {
  assertCanReadTransfers(ctx);
  const row = await repo.getAccountTransfer(getDb(), ctx, id);
  if (!row) throw notFound();
  return toAccountTransferResponse(row);
}

/**
 * Move money between financial accounts (bank ↔ cash ↔ momo).
 * Posts a balanced asset journal immediately (debit destination, credit source).
 */
export async function createAccountTransfer(ctx: Ctx, body: CreateAccountTransferBody) {
  assertCanWriteTransfers(ctx);
  const db = getDb();
  const from = await repo.getFinancialAccount(db, ctx, body.fromFinancialAccountId);
  const to = await repo.getFinancialAccount(db, ctx, body.toFinancialAccountId);
  if (!from || !to) throw notFound();
  if (from.status !== 'active' || to.status !== 'active') {
    throw conflict('Both financial accounts must be active.');
  }
  if (from.ledgerAccountId === to.ledgerAccountId) {
    throw validationFailed([
      {
        field: 'toFinancialAccountId',
        code: 'invalid',
        message: 'Accounts must map to different ledger asset accounts',
      },
    ]);
  }
  const currency = (body.currency ?? from.currency ?? 'TZS') as 'TZS' | 'USD' | 'EUR';
  if (from.currency !== to.currency || from.currency !== currency) {
    throw conflict('Transfers require matching currencies on both accounts.');
  }

  const year = await repo.findOpenFinancialYearCovering(db, ctx, body.transferDate);
  if (!year) {
    throw conflict('No open financial year covers the transfer date.');
  }

  const transferId = crypto.randomUUID();
  const entryNumber = `XFER-${transferId.replace(/-/g, '').slice(0, 12)}`;
  let journalId: string;
  try {
    journalId = await repo.insertJournal(db, ctx, {
      financialYearId: year.id,
      entryNumber,
      journalDate: body.transferDate,
      memo:
        body.memo ??
        `Transfer ${from.code} → ${to.code}${body.reference ? ` (${body.reference})` : ''}`,
      lines: [
        {
          accountId: to.ledgerAccountId,
          debitMinor: body.amountMinor,
          creditMinor: 0,
          currency,
          memo: body.memo,
        },
        {
          accountId: from.ledgerAccountId,
          debitMinor: 0,
          creditMinor: body.amountMinor,
          currency,
          memo: body.memo,
        },
      ],
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('Transfer journal entry number already exists.');
    throw e;
  }

  await repo.markJournalPosted(db, ctx, journalId);
  const id = await repo.insertAccountTransfer(db, ctx, { ...body, currency }, journalId);
  await writeAudit(db, ctx, {
    action: 'finance.transfer.created',
    entityType: 'account_transfer',
    entityId: id,
    metadata: {
      journalId,
      fromFinancialAccountId: body.fromFinancialAccountId,
      toFinancialAccountId: body.toFinancialAccountId,
      amountMinor: body.amountMinor,
    },
  });
  return getAccountTransfer(ctx, id);
}

async function mapReconciliation(ctx: Ctx, id: string) {
  const db = getDb();
  const row = await repo.getAccountReconciliation(db, ctx, id);
  if (!row) throw notFound();
  const clearedNetMinor = await repo.sumClearedNetMinor(db, ctx, id);
  const clearedIds = await repo.listClearedJournalLineIds(db, ctx, id);
  const differenceMinor =
    row.beginningBalanceMinor + clearedNetMinor - row.statementBalanceMinor;
  return toAccountReconciliationResponse(row, {
    clearedCount: clearedIds.length,
    clearedNetMinor,
    differenceMinor,
  });
}

export async function listAccountReconciliations(
  ctx: Ctx,
  query: ListAccountReconciliationsQuery,
) {
  assertCanReadReconciliations(ctx);
  const rows = await repo.listAccountReconciliations(getDb(), ctx, query);
  return {
    data: await Promise.all(rows.map((r: any) => mapReconciliation(ctx, r.id))),
  };
}

export async function getAccountReconciliation(ctx: Ctx, id: string) {
  assertCanReadReconciliations(ctx);
  const db = getDb();
  const row = await repo.getAccountReconciliation(db, ctx, id);
  if (!row) throw notFound();
  const detail = await mapReconciliation(ctx, id);
  const fa = await repo.getFinancialAccount(db, ctx, row.financialAccountId);
  if (!fa) throw notFound();
  const lines = await repo.listReconcilableJournalLines(
    db,
    ctx,
    fa.ledgerAccountId,
    row.statementDate,
    id,
  );
  return { ...detail, lines };
}

/**
 * Open a statement reconciliation for a financial account.
 * Beginning balance = last completed statement balance (or 0).
 */
export async function createAccountReconciliation(
  ctx: Ctx,
  body: CreateAccountReconciliationBody,
) {
  assertCanWriteReconciliations(ctx);
  const db = getDb();
  const fa = await repo.getFinancialAccount(db, ctx, body.financialAccountId);
  if (!fa) throw notFound();
  if (fa.status !== 'active') throw conflict('Financial account must be active.');

  const existingOpen = await repo.findOpenAccountReconciliation(
    db,
    ctx,
    body.financialAccountId,
  );
  if (existingOpen) {
    throw conflict('An open reconciliation already exists for this account.');
  }

  const last = await repo.findLatestCompletedReconciliation(
    db,
    ctx,
    body.financialAccountId,
  );
  const beginningBalanceMinor = last?.statementBalanceMinor ?? 0;
  const id = await repo.insertAccountReconciliation(
    db,
    ctx,
    body,
    beginningBalanceMinor,
    fa.currency,
  );
  await writeAudit(db, ctx, {
    action: 'finance.reconciliation.created',
    entityType: 'account_reconciliation',
    entityId: id,
    metadata: {
      financialAccountId: body.financialAccountId,
      statementDate: body.statementDate,
      statementBalanceMinor: body.statementBalanceMinor,
    },
  });
  return getAccountReconciliation(ctx, id);
}

export async function setReconciliationClears(
  ctx: Ctx,
  reconciliationId: string,
  body: SetReconciliationClearsBody,
) {
  assertCanWriteReconciliations(ctx);
  const db = getDb();
  const row = await repo.getAccountReconciliation(db, ctx, reconciliationId);
  if (!row) throw notFound();
  if (row.status !== 'open') throw conflict('Only open reconciliations can be edited.');

  const fa = await repo.getFinancialAccount(db, ctx, row.financialAccountId);
  if (!fa) throw notFound();

  const uniqueIds = [...new Set(body.journalLineIds)];
  try {
    await repo.assertJournalLinesBelongToLedger(
      db,
      ctx,
      fa.ledgerAccountId,
      uniqueIds,
      row.statementDate,
    );
  } catch {
    throw validationFailed([
      {
        field: 'journalLineIds',
        code: 'invalid',
        message: 'One or more lines are not posted on this account on or before the statement date',
      },
    ]);
  }

  await repo.replaceReconciliationClears(db, ctx, reconciliationId, uniqueIds);
  await writeAudit(db, ctx, {
    action: 'finance.reconciliation.clears_set',
    entityType: 'account_reconciliation',
    entityId: reconciliationId,
    metadata: { clearedCount: uniqueIds.length },
  });
  return getAccountReconciliation(ctx, reconciliationId);
}

export async function completeAccountReconciliation(ctx: Ctx, reconciliationId: string) {
  assertCanWriteReconciliations(ctx);
  const db = getDb();
  const row = await repo.getAccountReconciliation(db, ctx, reconciliationId);
  if (!row) throw notFound();
  if (row.status !== 'open') throw conflict('Only open reconciliations can be completed.');

  const clearedNetMinor = await repo.sumClearedNetMinor(db, ctx, reconciliationId);
  const differenceMinor =
    row.beginningBalanceMinor + clearedNetMinor - row.statementBalanceMinor;
  if (differenceMinor !== 0) {
    throw conflict(
      `Reconciliation is out of balance by ${differenceMinor} minor units. Clear lines until the difference is zero.`,
    );
  }

  await repo.markReconciliationCompleted(db, ctx, reconciliationId);
  await writeAudit(db, ctx, {
    action: 'finance.reconciliation.completed',
    entityType: 'account_reconciliation',
    entityId: reconciliationId,
    metadata: {
      statementBalanceMinor: row.statementBalanceMinor,
      clearedNetMinor,
    },
  });
  return getAccountReconciliation(ctx, reconciliationId);
}

export async function cancelAccountReconciliation(ctx: Ctx, reconciliationId: string) {
  assertCanWriteReconciliations(ctx);
  const db = getDb();
  const row = await repo.getAccountReconciliation(db, ctx, reconciliationId);
  if (!row) throw notFound();
  if (row.status !== 'open') throw conflict('Only open reconciliations can be cancelled.');

  await repo.deleteReconciliationClears(db, ctx, reconciliationId);
  await repo.markReconciliationCancelled(db, ctx, reconciliationId);
  await writeAudit(db, ctx, {
    action: 'finance.reconciliation.cancelled',
    entityType: 'account_reconciliation',
    entityId: reconciliationId,
  });
  return mapReconciliation(ctx, reconciliationId);
}

export async function reverseJournal(ctx: Ctx, id: string) {
  assertCanReverseJournals(ctx);
  const db = getDb();
  const original = await repo.getJournal(db, ctx, id);
  if (!original) throw notFound();
  if (original.status !== 'posted') {
    throw conflict('Only posted journals can be reversed.');
  }
  const existingReversal = await repo.findReversalForJournal(db, ctx, id);
  if (existingReversal) {
    throw conflict('Journal already has a reversing entry.');
  }
  const year = await repo.getFinancialYear(db, ctx, original.financialYearId);
  if (!year) throw notFound();
  if (year.status !== 'open') {
    throw conflict('Cannot reverse in a closed financial year.');
  }

  const lines = await repo.listJournalLines(db, ctx, id);
  if (lines.length < 2) throw conflict('Journal has insufficient lines to reverse.');
  if (!journalLinesBalance(lines)) throw conflict('Original journal lines must balance.');

  const entryNumber = `${original.entryNumber}-R`;
  let reversalId: string;
  try {
    reversalId = await repo.insertReversingJournal(db, ctx, {
      financialYearId: original.financialYearId,
      entryNumber,
      journalDate: original.journalDate,
      memo: original.memo
        ? `Reversal of ${original.entryNumber}: ${original.memo}`
        : `Reversal of ${original.entryNumber}`,
      paymentMethod: original.paymentMethod,
      reversesEntryId: id,
      lines: lines.map((line: any) => ({
        accountId: line.accountId,
        fundId: line.fundId,
        debitMinor: line.creditMinor,
        creditMinor: line.debitMinor,
        currency: line.currency,
        memo: line.memo,
      })),
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw conflict('Reversal entry number already exists.');
    }
    throw e;
  }

  await repo.markJournalReversed(db, ctx, id);
  await writeAudit(db, ctx, {
    action: 'finance.journal.reversed',
    entityType: 'journal',
    entityId: id,
    metadata: { reversalId },
  });
  await writeAudit(db, ctx, {
    action: 'finance.journal.reversal_posted',
    entityType: 'journal',
    entityId: reversalId,
    metadata: { reversesEntryId: id },
  });

  return {
    original: await getJournal(ctx, id),
    reversal: await getJournal(ctx, reversalId),
  };
}

type ExpenseLike = {
  id: string;
  accountId: string | null;
  paymentAccountId: string | null;
  fundId: string | null;
  amountMinor: number;
  currency: string;
  expenseDate: string;
  purpose: string | null;
  status: string;
  journalId: string | null;
};

/**
 * Create + post a balanced payment journal for an approved expense.
 * Debit expense account, credit payment (cash/bank) account.
 */
export async function postApprovedExpense(ctx: Ctx, expense: ExpenseLike) {
  if (expense.journalId) {
    return { journalId: expense.journalId, alreadyPosted: true as const };
  }
  if (expense.status !== 'approved' && expense.status !== 'posted') {
    throw conflict('Only approved expenses can be posted to the journal.');
  }
  if (!expense.accountId || !expense.paymentAccountId) {
    throw validationFailed([
      {
        field: 'accountId',
        code: 'required',
        message: 'accountId and paymentAccountId are required to post an expense',
      },
    ]);
  }
  if (expense.accountId === expense.paymentAccountId) {
    throw validationFailed([
      {
        field: 'paymentAccountId',
        code: 'invalid',
        message: 'paymentAccountId must differ from accountId',
      },
    ]);
  }

  const db = getDb();
  const expenseAccount = await repo.getAccount(db, ctx, expense.accountId);
  const paymentAccount = await repo.getAccount(db, ctx, expense.paymentAccountId);
  if (!expenseAccount || !paymentAccount) throw notFound();

  const year = await repo.findOpenFinancialYearCovering(db, ctx, expense.expenseDate);
  if (!year) {
    throw conflict('No open financial year covers the expense date.');
  }

  const entryNumber = `EXP-${expense.id.replace(/-/g, '').slice(0, 12)}`;
  let journalId: string;
  try {
    journalId = await repo.insertJournal(db, ctx, {
      financialYearId: year.id,
      entryNumber,
      journalDate: expense.expenseDate,
      memo: expense.purpose ?? `Expense ${expense.id}`,
      lines: [
        {
          accountId: expense.accountId,
          fundId: expense.fundId ?? undefined,
          debitMinor: expense.amountMinor,
          creditMinor: 0,
          currency: expense.currency as 'TZS' | 'USD',
        },
        {
          accountId: expense.paymentAccountId,
          fundId: expense.fundId ?? undefined,
          debitMinor: 0,
          creditMinor: expense.amountMinor,
          currency: expense.currency as 'TZS' | 'USD',
        },
      ],
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw conflict('Expense journal entry already exists.');
    }
    throw e;
  }

  await repo.markJournalPosted(db, ctx, journalId);
  await writeAudit(db, ctx, {
    action: 'finance.expense.posted',
    entityType: 'expense',
    entityId: expense.id,
    metadata: { journalId },
  });
  return { journalId, alreadyPosted: false as const };
}

async function assertProjectMediaIds(
  db: ReturnType<typeof getDb>,
  ctx: Ctx,
  mediaIds: string[],
): Promise<void> {
  for (const mediaId of mediaIds) {
    const media = await getMediaAsset(db, ctx, mediaId);
    if (!media) {
      throw validationFailed([
        {
          field: 'mediaIds',
          code: 'not_found',
          message: 'One or more project images were not found for this church',
        },
      ]);
    }
  }
}

export async function listProjects(ctx: Ctx, query: ListProjectsQuery) {
  assertCanReadProjects(ctx);
  const db = getDb();
  const rows = await repo.listProjects(db, ctx, query);
  const mediaRows = await repo.listProjectMediaForProjects(
    db,
    ctx,
    rows.map((r: any) => r.id),
  );
  const mediaByProject = new Map<string, typeof mediaRows>();
  for (const m of mediaRows) {
    const list = mediaByProject.get(m.projectId) ?? [];
    list.push(m);
    mediaByProject.set(m.projectId, list);
  }
  return {
    data: rows.map((row: any) =>
      toProjectResponse(row, { media: mediaByProject.get(row.id) ?? [] }),
    ),
  };
}

export async function getProject(ctx: Ctx, id: string) {
  assertCanReadProjects(ctx);
  const db = getDb();
  const row = await repo.getProject(db, ctx, id);
  if (!row) throw notFound();
  const isFinance = can(ctx, 'projects:write');
  const actorPersonId = isFinance
    ? null
    : ((await findPersonIdForUser(db, ctx)) ?? ctx.actor.personId ?? null);

  let contributions = await repo.listProjectContributions(db, ctx, id);
  let commitments = await repo.listProjectCommitments(db, ctx, id);
  const interestRequests = isFinance
    ? await repo.listProjectInterests(db, ctx, id, 'pending')
    : [];
  if (!isFinance) {
    contributions = contributions.filter((c: any) => c.personId === actorPersonId);
    commitments = commitments.filter((c: any) => c.personId === actorPersonId);
  }

  const assignments = await repo.listProjectAssignments(db, ctx, id);
  const media = await repo.listProjectMedia(db, ctx, id);
  const postedMinor = await repo.sumProjectContributionsByStatus(db, ctx, id, 'posted');
  const pendingMinor = isFinance
    ? await repo.sumProjectContributionsByStatus(db, ctx, id, 'pending')
    : contributions
        .filter((c: any) => c.status === 'pending')
        .reduce((sum: any, c: any) => sum + c.amountMinor, 0);
  const committedMinor = isFinance
    ? await repo.sumProjectCommitments(db, ctx, id)
    : commitments
        .filter((c: any) => c.status !== 'cancelled')
        .reduce((sum: any, c: any) => sum + c.amountMinor, 0);

  return toProjectResponse(row, {
    assignments: isFinance ? assignments : assignments.filter((a: any) => a.personId === actorPersonId),
    contributions,
    commitments,
    interestRequests,
    media,
    postedMinor,
    pendingMinor,
    committedMinor,
  });
}

export async function createProject(ctx: Ctx, body: CreateProjectBody) {
  assertCanWriteProjects(ctx);
  assertProjectPolicyAllowed(body.contributionPolicy);
  const db = getDb();
  if (body.endsOn && body.startsOn && body.endsOn < body.startsOn) {
    throw validationFailed([
      { field: 'endsOn', code: 'invalid_range', message: 'endsOn must be on or after startsOn' },
    ]);
  }
  if (body.organisationalUnitId) {
    const unit = await getUnitById(db, ctx, body.organisationalUnitId);
    if (!unit) throw notFound();
  }
  if (body.fundId) {
    const fund = await repo.getFund(db, ctx, body.fundId);
    if (!fund) throw notFound();
  }
  if (body.budgetId) {
    const budget = await repo.getBudget(db, ctx, body.budgetId);
    if (!budget) throw notFound();
  }
  if (body.ownerPersonId) {
    const person = await getPersonInChurch(db, ctx, body.ownerPersonId);
    if (!person) throw notFound();
  }
  if (body.mediaIds?.length) {
    await assertProjectMediaIds(db, ctx, body.mediaIds);
  }
  try {
    const id = await repo.insertProject(db, ctx, body);
    if (body.mediaIds?.length) {
      await repo.replaceProjectMedia(db, ctx, id, body.mediaIds);
    }
    if ((body.status ?? 'active') === 'active') {
      await repo.setProjectLifecycleStatus(db, ctx, id, 'active', {
        publishedAt: new Date(),
      });
    }
    await writeAudit(db, ctx, {
      action: 'finance.project.created',
      entityType: 'project',
      entityId: id,
    });
    return getProject(ctx, id);
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('Project code already exists.');
    throw e;
  }
}

export async function updateProject(
  ctx: Ctx,
  id: string,
  body: UpdateProjectBody,
) {
  assertCanWriteProjects(ctx);
  assertProjectPolicyAllowed(body.contributionPolicy);
  const db = getDb();
  const existing = await repo.getProject(db, ctx, id);
  if (!existing) throw notFound();
  if (existing.status === 'closed') {
    throw conflict('Closed projects cannot be edited.');
  }
  if (
    body.endsOn !== undefined &&
    body.endsOn !== null &&
    (body.startsOn ?? existing.startsOn) &&
    body.endsOn < (body.startsOn ?? existing.startsOn)!
  ) {
    throw validationFailed([
      {
        field: 'endsOn',
        code: 'invalid_range',
        message: 'endsOn must be on or after startsOn',
      },
    ]);
  }
  if (body.organisationalUnitId) {
    const unit = await getUnitById(db, ctx, body.organisationalUnitId);
    if (!unit) throw notFound();
  }
  if (body.fundId) {
    const fund = await repo.getFund(db, ctx, body.fundId);
    if (!fund) throw notFound();
  }
  if (body.fundId !== undefined) {
    await assertRestrictedFundChangeAllowed(db, ctx, {
      fromFundId: existing.fundId,
      toFundId: body.fundId,
      allowRestrictedFundChange: body.allowRestrictedFundChange,
      fundChangeNote: body.fundChangeNote,
    });
  }
  if (body.budgetId) {
    const budget = await repo.getBudget(db, ctx, body.budgetId);
    if (!budget) throw notFound();
  }
  if (body.ownerPersonId) {
    const person = await getPersonInChurch(db, ctx, body.ownerPersonId);
    if (!person) throw notFound();
  }
  if (body.status === 'active' && existing.status === 'draft') {
    throw conflict('Use submit + approval to publish a draft project.');
  }
  if (body.mediaIds) {
    await assertProjectMediaIds(db, ctx, body.mediaIds);
  }
  try {
    await repo.updateProject(db, ctx, id, body);
    if (body.mediaIds) {
      await repo.replaceProjectMedia(db, ctx, id, body.mediaIds);
    }
    if (body.allowRestrictedFundChange && body.fundId !== undefined) {
      await writeAudit(db, ctx, {
        action: 'finance.project.fund_redesignated',
        entityType: 'project',
        entityId: id,
        metadata: {
          fromFundId: existing.fundId,
          toFundId: body.fundId,
          note: body.fundChangeNote ?? null,
        },
      });
    }
    await writeAudit(db, ctx, {
      action: 'finance.project.updated',
      entityType: 'project',
      entityId: id,
    });
    return getProject(ctx, id);
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('Project code already exists.');
    throw e;
  }
}

/** draft → pending_approval (leadership publish gate). */
export async function submitProject(ctx: Ctx, projectId: string) {
  assertCanWriteProjects(ctx);
  const db = getDb();
  const project = await repo.getProject(db, ctx, projectId);
  if (!project) throw notFound();
  if (project.status !== 'draft') {
    throw conflict('Only draft projects can be submitted for approval.');
  }
  const pending = await repo.findPendingProjectApproval(db, ctx, projectId);
  if (pending) throw conflict('A pending approval already exists for this project.');

  await repo.setProjectLifecycleStatus(db, ctx, projectId, 'pending_approval');
  const approvalId = await insertApprovalRequest(db, ctx, 'project', projectId);
  await writeAudit(db, ctx, {
    action: 'finance.project.submitted',
    entityType: 'project',
    entityId: projectId,
    metadata: { approvalId },
  });
  void (async () => {
    const approvers = await findUsersWithAnyPermission(
      db,
      ctx.churchId,
      approverPermissionsForSubject('project'),
      [ctx.actor.userAccountId],
    );
    await emitWorkflowNotifications({
      ctx,
      recipientUserIds: approvers,
      kind: 'approval_requested',
      tone: 'warning',
      title: `Project awaiting approval: ${project.name}`,
      body: project.purpose?.slice(0, 180) ?? project.code,
      href: `/admin/approvals?inspect=${approvalId}`,
      subjectType: 'project',
      subjectId: projectId,
      sms: { type: 'review_needed', kindLabel: 'project' },
    });
  })();
  return getProject(ctx, projectId);
}

/**
 * Close an active project: block open spend/pending gifts, record disposition
 * to the church unrestricted fund (never a silent restricted redirect).
 */
export async function closeProject(
  ctx: Ctx,
  projectId: string,
  body: CloseProjectBody,
) {
  assertCanWriteProjects(ctx);
  const db = getDb();
  const project = await repo.getProject(db, ctx, projectId);
  if (!project) throw notFound();
  if (project.status !== 'active') {
    throw conflict('Only active projects can be closed.');
  }

  const pendingMinor = await repo.sumProjectContributionsByStatus(db, ctx, projectId,
    'pending',
  );
  if (pendingMinor > 0) {
    throw conflict(
      'Cannot close while contributions are pending verification. Verify or reject them first.',
    );
  }

  const openExpenses = await countOpenExpensesForProject(db, ctx, projectId);
  if (openExpenses > 0) {
    throw conflict(
      'Cannot close while project expenses are still draft, pending approval, or approved unpaid.',
    );
  }

  const dispositionFund = body.dispositionToFundId
    ? await repo.getFund(db, ctx, body.dispositionToFundId)
    : await resolveDefaultUnrestrictedFund(db, ctx);
  if (!dispositionFund) {
    throw conflict(
      'No unrestricted GENERAL fund found for remaining-fund disposition. Seed finance makeup first.',
    );
  }
  if (dispositionFund.fundType !== 'unrestricted') {
    throw validationFailed([
      {
        field: 'dispositionToFundId',
        code: 'invalid',
        message: 'Remaining project funds must be disposed to an unrestricted fund',
      },
    ]);
  }

  // If the project fund is restricted/designated and differs from disposition target,
  // require the explicit note (already required) and audit — never rewrite journal history.
  if (project.fundId && project.fundId !== dispositionFund.id) {
    const projectFund = await repo.getFund(db, ctx, project.fundId);
    if (projectFund && (projectFund.fundType === 'restricted' || projectFund.fundType === 'designated')) {
      await writeAudit(db, ctx, {
        action: 'finance.project.disposition_declared',
        entityType: 'project',
        entityId: projectId,
        metadata: {
          fromFundId: project.fundId,
          toFundId: dispositionFund.id,
          note: body.dispositionNote,
        },
      });
    }
  }

  await repo.setProjectLifecycleStatus(db, ctx, projectId, 'closed', {
    closedAt: new Date(),
    closedByUserId: ctx.actor.userAccountId,
    dispositionToFundId: dispositionFund.id,
    dispositionNote: body.dispositionNote,
    accountabilityReport: body.accountabilityReport ?? null,
  });
  await writeAudit(db, ctx, {
    action: 'finance.project.closed',
    entityType: 'project',
    entityId: projectId,
    metadata: {
      dispositionToFundId: dispositionFund.id,
      dispositionNote: body.dispositionNote,
    },
  });
  return getProject(ctx, projectId);
}

export async function assignProjectPerson(
  ctx: Ctx,
  projectId: string,
  body: CreateProjectAssignmentBody,
) {
  assertCanAssignProjects(ctx);
  const db = getDb();
  const project = await repo.getProject(db, ctx, projectId);
  if (!project) throw notFound();
  if (project.status !== 'active') {
    throw conflict('Only active projects accept assignments.');
  }
  const person = await getPersonInChurch(db, ctx, body.personId);
  if (!person) throw notFound();
  try {
    const id = await repo.insertProjectAssignment(db, ctx, projectId, body);
    await writeAudit(db, ctx, {
      action: 'finance.project.assigned',
      entityType: 'project',
      entityId: projectId,
      metadata: { assignmentId: id, personId: body.personId },
    });
    const row = await repo.getProjectAssignment(db, ctx, id);
    if (!row) throw notFound();
    return toProjectAssignmentResponse(row);
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw conflict('Person is already assigned to this project.');
    }
    throw e;
  }
}

export async function recordProjectContribution(
  ctx: Ctx,
  projectId: string,
  body: CreateProjectContributionBody,
) {
  assertCanRecordProjectPayment(ctx);
  const db = getDb();
  const project = await repo.getProject(db, ctx, projectId);
  if (!project) throw notFound();
  if (project.status !== 'active') {
    throw conflict('Only active projects accept contributions.');
  }
  if (project.contributionPolicy === 'required') {
    throw conflict('Required contribution projects are not enabled.');
  }

  const isFinance = can(ctx, 'projects:write');
  let personId = body.personId;
  if (!isFinance) {
    personId = (await findPersonIdForUser(db, ctx)) ?? ctx.actor.personId ?? undefined;
    if (!personId) {
      throw validationFailed([
        {
          field: 'personId',
          code: 'required',
          message: 'No person linked to this account',
        },
      ]);
    }
  } else if (personId) {
    const person = await getPersonInChurch(db, ctx, personId);
    if (!person) throw notFound();
  }

  if (body.commitmentId) {
    const commitment = await repo.getProjectCommitment(db, ctx, body.commitmentId);
    if (!commitment || commitment.projectId !== projectId) throw notFound();
    if (commitment.status === 'cancelled') {
      throw conflict('Cannot record against a cancelled commitment.');
    }
    if (!isFinance && commitment.personId !== personId) {
      throw forbidden('You can only pay against your own commitment.');
    }
  }

  const id = await repo.insertProjectContribution(db, ctx, projectId, {
    ...body,
    personId,
  });
  await writeAudit(db, ctx, {
    action: 'finance.project.contribution.recorded',
    entityType: 'project_contribution',
    entityId: id,
    metadata: {
      projectId,
      amountMinor: body.amountMinor,
      status: 'pending',
      source: isFinance ? 'finance' : 'member',
    },
  });
  const row = await repo.getProjectContribution(db, ctx, id);
  if (!row) throw notFound();
  return toProjectContributionResponse(row);
}

export async function decideProjectContribution(
  ctx: Ctx,
  contributionId: string,
  body: DecideProjectContributionBody,
) {
  assertCanWriteProjects(ctx);
  const db = getDb();
  const row = await repo.getProjectContributionInChurch(db, ctx, contributionId);
  if (!row) throw notFound();
  if (row.status !== 'pending') {
    throw conflict('Only pending contributions can be decided.');
  }
  if (row.recordedByUserId && row.recordedByUserId === ctx.actor.userAccountId) {
    throw forbidden('You cannot verify a contribution you recorded.');
  }

  if (body.action === 'verify') {
    const project = await repo.getProject(db, ctx, row.projectId);
    if (!project) throw notFound();
    const accounts = await resolveProjectPostingAccounts(db, ctx, row, {
      incomeAccountId: body.incomeAccountId,
      depositAccountId: body.depositAccountId,
    });
    const journalId = await postProjectContributionJournal(
      db,
      ctx,
      row,
      project,
      accounts,
    );
    await repo.markProjectContributionPosted(
      db,
      ctx,
      contributionId,
      journalId,
      body.commitmentId ?? row.commitmentId,
    );
    const afterPost = await repo.getProjectContribution(db, ctx, contributionId);
    if (!afterPost) throw notFound();
    const commitmentId = await allocateContributionToCommitment(db, ctx, afterPost, {
      commitmentId: body.commitmentId,
    });
    if (commitmentId) {
      await refreshCommitmentStatus(db, ctx, commitmentId);
    }
  } else {
    await repo.markProjectContributionRejected(db, ctx, contributionId, body.reason!);
  }

  await writeAudit(db, ctx, {
    action: `finance.project.contribution.${body.action}`,
    entityType: 'project_contribution',
    entityId: contributionId,
    metadata: { reason: body.reason ?? null },
  });
  const after = await repo.getProjectContribution(db, ctx, contributionId);
  if (!after) throw notFound();
  return toProjectContributionResponse(after);
}

export async function createProjectCommitment(
  ctx: Ctx,
  projectId: string,
  body: CreateProjectCommitmentBody,
) {
  assertCanRecordProjectPayment(ctx);
  const db = getDb();
  const project = await repo.getProject(db, ctx, projectId);
  if (!project) throw notFound();
  if (project.status !== 'active') {
    throw conflict('Only active projects accept commitments.');
  }
  if (project.contributionPolicy !== 'voluntary_commitment') {
    throw conflict(
      'Commitments require contributionPolicy voluntary_commitment on the project.',
    );
  }

  const isFinance = can(ctx, 'projects:write');
  let personId = body.personId;
  if (!isFinance) {
    personId = (await findPersonIdForUser(db, ctx)) ?? ctx.actor.personId ?? undefined;
  }
  if (!personId) {
    throw validationFailed([
      {
        field: 'personId',
        code: 'required',
        message: isFinance
          ? 'personId is required'
          : 'No person linked to this account',
      },
    ]);
  }
  const person = await getPersonInChurch(db, ctx, personId);
  if (!person) throw notFound();

  const id = await repo.insertProjectCommitment(db, ctx, projectId, {
    ...body,
    personId,
  });
  await writeAudit(db, ctx, {
    action: 'finance.project.commitment.created',
    entityType: 'project_commitment',
    entityId: id,
    metadata: {
      projectId,
      personId,
      amountMinor: body.amountMinor,
      source: isFinance ? 'finance' : 'member',
    },
  });
  const row = await repo.getProjectCommitment(db, ctx, id);
  if (!row) throw notFound();
  return toProjectCommitmentResponse(row);
}

export async function expressProjectInterest(
  ctx: Ctx,
  projectId: string,
  body: ExpressProjectInterestBody,
) {
  assertCanExpressProjectInterest(ctx);
  const db = getDb();
  const project = await repo.getProject(db, ctx, projectId);
  if (!project) throw notFound();
  if (project.status !== 'active') {
    throw conflict('Only active projects accept interest.');
  }

  let personId = body.personId;
  if (personId) {
    if (!can(ctx, 'projects:assign') && !can(ctx, 'projects:write')) {
      throw forbidden();
    }
  } else {
    personId = (await findPersonIdForUser(db, ctx)) ?? undefined;
  }
  if (!personId) {
    throw validationFailed([
      {
        field: 'personId',
        code: 'required',
        message: 'No person linked to this account; pass personId or link a person',
      },
    ]);
  }
  const person = await getPersonInChurch(db, ctx, personId);
  if (!person) throw notFound();

  const pending = await repo.findPendingProjectInterest(db, ctx, projectId, personId);
  if (pending) {
    throw conflict('A pending interest request already exists for this person.');
  }

  try {
    const id = await repo.insertProjectInterest(db, ctx, projectId, personId, body);
    await writeAudit(db, ctx, {
      action: 'finance.project.interest',
      entityType: 'project',
      entityId: projectId,
      metadata: { interestRequestId: id, personId },
    });
    const row = await repo.getProjectInterest(db, ctx, id);
    if (!row) throw notFound();
    return toProjectInterestResponse(row);
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw conflict('A pending interest request already exists for this person.');
    }
    throw e;
  }
}

export async function decideProjectInterest(
  ctx: Ctx,
  interestRequestId: string,
  body: DecideProjectInterestBody,
) {
  assertCanAssignProjects(ctx);
  const db = getDb();
  const existing = await repo.getProjectInterest(db, ctx, interestRequestId);
  if (!existing) throw notFound();
  if (existing.status !== 'pending') {
    throw conflict('Interest request is already decided.');
  }

  let resultingAssignmentId: string | undefined;
  if (body.action === 'accept') {
    try {
      resultingAssignmentId = await repo.insertProjectAssignment(
        db,
        ctx,
        existing.projectId,
        {
          personId: existing.personId,
          role: body.role ?? 'volunteer',
          status: 'active',
        },
      );
    } catch (e) {
      if (isUniqueViolation(e)) {
        // Already assigned — still accept the interest request
        const assignments = await repo.listProjectAssignments(db, ctx, existing.projectId);
        resultingAssignmentId = assignments.find(
          (a: any) => a.personId === existing.personId,
        )?.id;
      } else {
        throw e;
      }
    }
  }

  await repo.decideProjectInterestRow(
    db,
    ctx,
    interestRequestId,
    body.action === 'accept' ? 'accepted' : 'declined',
    body.decisionNote,
    resultingAssignmentId,
  );
  await writeAudit(db, ctx, {
    action: `finance.project.interest.${body.action}`,
    entityType: 'project_interest_request',
    entityId: interestRequestId,
    metadata: { resultingAssignmentId: resultingAssignmentId ?? null },
  });
  const row = await repo.getProjectInterest(db, ctx, interestRequestId);
  if (!row) throw notFound();
  return toProjectInterestResponse(row);
}

/** FIN-CFG-08 — church expense/budget auto-approve caps (null = always dual-control). */
export async function getApprovalCaps(ctx: Ctx) {
  assertCanReadAccounts(ctx);
  const settingsRow = await getChurchSettings(getDb(), ctx);
  const raw =
    (settingsRow?.settings as Record<string, unknown> | undefined) ?? {};
  const thresholds = resolveChurchSettings(raw).thresholds;
  return {
    expenseAutoApproveMaxMinor: thresholds.expenseAutoApproveMaxMinor,
    budgetAutoApproveMaxMinor: thresholds.budgetAutoApproveMaxMinor,
  };
}

export async function updateApprovalCaps(ctx: Ctx, body: UpdateApprovalCapsBody) {
  assertCanWriteAccounts(ctx);
  const db = getDb();
  const existing = await getChurchSettings(db, ctx);
  const base =
    (existing?.settings as Record<string, unknown> | undefined) ?? {};

  const thresholdsPatch: Record<string, unknown> = {};
  if (body.expenseAutoApproveMaxMinor !== undefined) {
    thresholdsPatch.expenseAutoApproveMaxMinor = body.expenseAutoApproveMaxMinor;
  }
  if (body.budgetAutoApproveMaxMinor !== undefined) {
    thresholdsPatch.budgetAutoApproveMaxMinor = body.budgetAutoApproveMaxMinor;
  }

  // Store explicit null so resolve keeps dual-control; deepMerge would delete null keys.
  const nextThresholds = {
    ...((base.thresholds as Record<string, unknown> | undefined) ?? {}),
    ...thresholdsPatch,
  };
  const merged = {
    ...base,
    thresholds: nextThresholds,
  };

  const fieldErrors = validateChurchSettingsDocument(merged);
  if (fieldErrors.length > 0) {
    throw validationFailed(fieldErrors);
  }

  await upsertChurchSettings(db, ctx, merged);
  await writeAudit(db, ctx, {
    action: 'finance.approval_caps.updated',
    entityType: 'church_settings',
    entityId: ctx.churchId,
    metadata: thresholdsPatch,
  });

  return getApprovalCaps(ctx);
}
