import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import { conflict, notFound, validationFailed } from '@/platform/errors';
import { can } from '@/modules/access-control/can';
import { forbidden } from '@/platform/errors';
import { parseCsv } from '@/modules/imports/csv';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
} from '@/platform/twigga/document';
import type {
  CreateBudgetBody,
  CreateExpenseBody,
  ListExpensesQuery,
  UpdateExpenseBody,
} from '@/modules/governance/schemas';
import type { ApprovalSubjectSummary } from '@/modules/governance/mappers';
import {
  auditStamp,
  getChildFinanceDoc,
  getChurchFinanceDoc,
  hydrateFinanceRow,
  listChildFinanceDocs,
  listChurchFinanceDocs,
  patchChildFinanceDoc,
  patchChurchFinanceDoc,
  saveChildFinanceDoc,
  saveChurchFinanceDoc,
} from './docs-twigga';
import {
  getFinancialAccountTwigga,
  getAccountReconciliationTwigga,
} from './repository-twigga';
import { assertCanWriteReconciliations } from './policies';

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : Number(v ?? 0) || 0;
}

function linesOf(journal: Record<string, unknown>) {
  const lines = Array.isArray(journal.lines) ? journal.lines : [];
  return lines
    .filter((l): l is Record<string, unknown> => !!l && typeof l === 'object')
    .filter((l) => !l.deletedAt);
}

async function otherDocs(ctx: Ctx, collection: string) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, collection),
    { limit: 500 },
  );
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return hydrateFinanceRow({ ...r.fields, id: r.fields.id ?? r.id });
    })
    .filter((f) => !f.deletedAt && String(f.churchId) === ctx.churchId);
}

export async function insertExpenseTwigga(ctx: Ctx, body: CreateExpenseBody) {
  const id = newId();
  await saveChurchFinanceDoc(ctx, 'expenses', {
    id,
    churchId: ctx.churchId,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    expenseDate: body.expenseDate,
    purpose: body.purpose,
    organisationalUnitId: body.organisationalUnitId ?? null,
    accountId: body.accountId ?? null,
    paymentAccountId: body.paymentAccountId ?? null,
    categoryId: body.categoryId ?? null,
    financialAccountId: body.financialAccountId ?? null,
    fundId: body.fundId ?? null,
    projectId: body.projectId ?? null,
    supplierId: body.supplierId ?? null,
    reimbursementPersonId: body.reimbursementPersonId ?? null,
    attachmentMediaId: body.attachmentMediaId ?? null,
    isRecurring: body.isRecurring ?? false,
    status: 'draft',
    journalId: null,
    paymentMethod: null,
    paymentReference: null,
    paymentAttachmentMediaId: null,
    paidAt: null,
    paidBy: null,
    ...auditStamp(ctx),
  });
  return id;
}

export async function updateExpenseTwigga(
  ctx: Ctx,
  id: string,
  patch: UpdateExpenseBody & { status?: string },
) {
  await patchChurchFinanceDoc(ctx, 'expenses', id, {
    ...(patch.amountMinor !== undefined ? { amountMinor: patch.amountMinor } : {}),
    ...(patch.currency !== undefined ? { currency: patch.currency } : {}),
    ...(patch.expenseDate !== undefined ? { expenseDate: patch.expenseDate } : {}),
    ...(patch.purpose !== undefined ? { purpose: patch.purpose } : {}),
    ...(patch.organisationalUnitId !== undefined
      ? { organisationalUnitId: patch.organisationalUnitId }
      : {}),
    ...(patch.accountId !== undefined ? { accountId: patch.accountId } : {}),
    ...(patch.paymentAccountId !== undefined
      ? { paymentAccountId: patch.paymentAccountId }
      : {}),
    ...(patch.categoryId !== undefined ? { categoryId: patch.categoryId } : {}),
    ...(patch.financialAccountId !== undefined
      ? { financialAccountId: patch.financialAccountId }
      : {}),
    ...(patch.fundId !== undefined ? { fundId: patch.fundId } : {}),
    ...(patch.projectId !== undefined ? { projectId: patch.projectId } : {}),
    ...(patch.supplierId !== undefined ? { supplierId: patch.supplierId } : {}),
    ...(patch.reimbursementPersonId !== undefined
      ? { reimbursementPersonId: patch.reimbursementPersonId }
      : {}),
    ...(patch.attachmentMediaId !== undefined
      ? { attachmentMediaId: patch.attachmentMediaId }
      : {}),
    ...(patch.isRecurring !== undefined ? { isRecurring: patch.isRecurring } : {}),
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function linkExpenseJournalTwigga(
  ctx: Ctx,
  expenseId: string,
  journalId: string,
  extras?: {
    paymentMethod?: string;
    paymentReference?: string;
    paymentAttachmentMediaId?: string;
    financialAccountId?: string;
    paymentAccountId?: string;
  },
) {
  await patchChurchFinanceDoc(ctx, 'expenses', expenseId, {
    journalId,
    status: 'posted',
    paidAt: new Date().toISOString(),
    paidBy: ctx.actor.userAccountId,
    paymentMethod: extras?.paymentMethod ?? null,
    paymentReference: extras?.paymentReference ?? null,
    ...(extras?.paymentAttachmentMediaId
      ? { paymentAttachmentMediaId: extras.paymentAttachmentMediaId }
      : {}),
    ...(extras?.financialAccountId
      ? { financialAccountId: extras.financialAccountId }
      : {}),
    ...(extras?.paymentAccountId
      ? { paymentAccountId: extras.paymentAccountId }
      : {}),
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function findExpenseApproverUserIdTwigga(
  ctx: Ctx,
  expenseId: string,
) {
  const approvals = await listChurchFinanceDocs(ctx, 'approval_requests');
  let latest: { actorUserId: string; actedAt: string } | null = null;
  for (const req of approvals) {
    if (req.subjectType !== 'expense' || String(req.subjectId) !== expenseId) {
      continue;
    }
    const actions = Array.isArray(req.actions) ? req.actions : [];
    for (const action of actions) {
      if (!action || typeof action !== 'object') continue;
      const row = action as Record<string, unknown>;
      if (row.action !== 'approve') continue;
      const actedAt = String(row.actedAt ?? '');
      if (!latest || actedAt > latest.actedAt) {
        latest = { actorUserId: String(row.actorUserId), actedAt };
      }
    }
  }
  return latest?.actorUserId ?? null;
}

export async function getExpenseTwigga(ctx: Ctx, id: string) {
  return getChurchFinanceDoc(ctx, 'expenses', id);
}

export async function listExpensesTwigga(ctx: Ctx, query: ListExpensesQuery) {
  let rows = await listChurchFinanceDocs(ctx, 'expenses');
  if (query.status) rows = rows.filter((r) => r.status === query.status);
  if (query.organisationalUnitId) {
    rows = rows.filter(
      (r) => String(r.organisationalUnitId) === query.organisationalUnitId,
    );
  }
  if (query.projectId) {
    rows = rows.filter((r) => String(r.projectId) === query.projectId);
  }
  return rows
    .sort((a, b) => {
      const date = String(b.expenseDate).localeCompare(String(a.expenseDate));
      if (date !== 0) return date;
      return String(b.createdAt).localeCompare(String(a.createdAt));
    })
    .slice(0, query.limit);
}

export async function countOpenExpensesForProjectTwigga(
  ctx: Ctx,
  projectId: string,
) {
  const open = new Set(['draft', 'pending_approval', 'approved']);
  return (await listChurchFinanceDocs(ctx, 'expenses')).filter(
    (r) => String(r.projectId) === projectId && open.has(String(r.status)),
  ).length;
}

export async function setExpenseStatusTwigga(
  ctx: Ctx,
  id: string,
  status: string,
) {
  await patchChurchFinanceDoc(ctx, 'expenses', id, {
    status,
    updatedBy: ctx.actor.userAccountId,
  });
}

async function budgetLinesOf(churchId: string, budget: Record<string, unknown>) {
  if (Array.isArray(budget.lines)) {
    return budget.lines.filter(
      (l): l is Record<string, unknown> => !!l && typeof l === 'object' && !l.deletedAt,
    );
  }
  return (await listChildFinanceDocs(churchId, 'budget_lines')).filter(
    (l) => String(l.budgetId) === String(budget.id),
  );
}

export async function insertBudgetTwigga(ctx: Ctx, body: CreateBudgetBody) {
  const id = newId();
  const stamp = auditStamp(ctx);
  const lines = body.lines.map((line) => ({
    id: newId(),
    budgetId: id,
    accountId: line.accountId,
    amountMinor: line.amountMinor,
    ...stamp,
  }));
  await saveChurchFinanceDoc(ctx, 'budgets', {
    id,
    churchId: ctx.churchId,
    financialYearId: body.financialYearId,
    fundId: body.fundId ?? null,
    organisationalUnitId: body.organisationalUnitId ?? null,
    name: body.name,
    periodKind: body.periodKind,
    periodKey: body.periodKey,
    startsOn: body.startsOn ?? null,
    endsOn: body.endsOn ?? null,
    status: 'draft',
    lines,
    ...stamp,
  });
  for (const line of lines) {
    await saveChildFinanceDoc(ctx.churchId, 'budget_lines', {
      ...line,
      churchId: ctx.churchId,
    });
  }
  return id;
}

export async function getBudgetRowTwigga(ctx: Ctx, id: string) {
  return getChurchFinanceDoc(ctx, 'budgets', id);
}

export async function listBudgetsTwigga(ctx: Ctx) {
  return (await listChurchFinanceDocs(ctx, 'budgets'))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 100);
}

export async function listBudgetLinesTwigga(ctx: Ctx, budgetId: string) {
  return (await listChildFinanceDocs(ctx.churchId, 'budget_lines')).filter(
    (l) => String(l.budgetId) === budgetId,
  );
}

export async function setBudgetStatusTwigga(
  ctx: Ctx,
  id: string,
  status: string,
) {
  await patchChurchFinanceDoc(ctx, 'budgets', id, {
    status,
    updatedBy: ctx.actor.userAccountId,
  });
}

export async function budgetVsActualTwigga(ctx: Ctx) {
  const budgets = await listChurchFinanceDocs(ctx, 'budgets');
  const out = [];
  for (const budget of budgets) {
    const lines = await budgetLinesOf(ctx.churchId, budget);
    out.push({
      budgetId: String(budget.id),
      name: String(budget.name),
      periodKind: String(budget.periodKind),
      periodKey: String(budget.periodKey),
      plannedMinor: lines.reduce((s, l) => s + num(l.amountMinor), 0),
    });
  }
  return out;
}

export async function moneyFlowTwigga(ctx: Ctx, from?: string, to?: string) {
  const [offerings, expenses, funds] = await Promise.all([
    listChurchFinanceDocs(ctx, 'offerings'),
    listChurchFinanceDocs(ctx, 'expenses'),
    listChurchFinanceDocs(ctx, 'funds'),
  ]);
  const inRange = (day: unknown, start?: string, end?: string) => {
    const value = String(day ?? '');
    if (start && value < start) return false;
    if (end && value > end) return false;
    return true;
  };
  const incomeMinor = offerings
    .filter((o) => inRange(o.serviceDate, from, to))
    .reduce((s, o) => s + num(o.amountMinor), 0);
  const counted = new Set(['approved', 'posted', 'pending_approval']);
  const expenseMinor = expenses
    .filter((e) => counted.has(String(e.status)) && inRange(e.expenseDate, from, to))
    .reduce((s, e) => s + num(e.amountMinor), 0);
  const byStatus = new Map<string, { count: number; totalMinor: number }>();
  for (const expense of expenses) {
    const status = String(expense.status);
    const current = byStatus.get(status) ?? { count: 0, totalMinor: 0 };
    current.count += 1;
    current.totalMinor += num(expense.amountMinor);
    byStatus.set(status, current);
  }
  return {
    incomeMinor,
    expenseMinor,
    netMinor: incomeMinor - expenseMinor,
    funds: funds.map((f) => ({
      id: String(f.id),
      code: String(f.code),
      name: String(f.name),
      fundType: String(f.fundType),
    })),
    disbursementsByStatus: [...byStatus.entries()].map(([status, row]) => ({
      status,
      count: row.count,
      totalMinor: row.totalMinor,
    })),
  };
}

export async function pledgeSnapshotTwigga(ctx: Ctx) {
  const pledges = await listChurchFinanceDocs(ctx, 'pledges');
  const byStatus = new Map<string, { count: number; totalMinor: number }>();
  for (const pledge of pledges) {
    const status = String(pledge.status);
    const current = byStatus.get(status) ?? { count: 0, totalMinor: 0 };
    current.count += 1;
    current.totalMinor += num(pledge.amountMinor);
    byStatus.set(status, current);
  }
  return [...byStatus.entries()].map(([status, row]) => ({
    status,
    count: row.count,
    totalMinor: row.totalMinor,
  }));
}

export async function trialBalanceTwigga(ctx: Ctx, from: string, to: string) {
  const [journals, accounts] = await Promise.all([
    listChurchFinanceDocs(ctx, 'journals'),
    listChurchFinanceDocs(ctx, 'accounts'),
  ]);
  const accountById = new Map(accounts.map((a) => [String(a.id), a]));
  const grouped = new Map<
    string,
    {
      accountId: string;
      code: string;
      name: string;
      accountType: string;
      currency: string;
      debitMinor: number;
      creditMinor: number;
    }
  >();
  for (const journal of journals) {
    if (journal.status !== 'posted') continue;
    const day = String(journal.journalDate);
    if (day < from || day > to) continue;
    for (const line of linesOf(journal)) {
      const account = accountById.get(String(line.accountId));
      if (!account) continue;
      const currency = String(line.currency ?? 'TZS');
      const key = `${account.id}|${currency}`;
      const current = grouped.get(key) ?? {
        accountId: String(account.id),
        code: String(account.code),
        name: String(account.name),
        accountType: String(account.accountType),
        currency,
        debitMinor: 0,
        creditMinor: 0,
      };
      current.debitMinor += num(line.debitMinor);
      current.creditMinor += num(line.creditMinor);
      grouped.set(key, current);
    }
  }
  const lines = [...grouped.values()]
    .sort((a, b) => a.code.localeCompare(b.code) || a.currency.localeCompare(b.currency))
    .map((l) => ({ ...l, netMinor: l.debitMinor - l.creditMinor }));
  const totalDebitMinor = lines.reduce((s, l) => s + l.debitMinor, 0);
  const totalCreditMinor = lines.reduce((s, l) => s + l.creditMinor, 0);
  return {
    from,
    to,
    lines,
    totalDebitMinor,
    totalCreditMinor,
    balanced: totalDebitMinor === totalCreditMinor,
  };
}

export async function resolveApprovalSubjectSummariesTwigga(
  ctx: Ctx,
  rows: ReadonlyArray<{ subjectType: string; subjectId: string }>,
): Promise<Map<string, ApprovalSubjectSummary>> {
  const out = new Map<string, ApprovalSubjectSummary>();
  const wanted = (type: string) =>
    new Set(rows.filter((r) => r.subjectType === type).map((r) => r.subjectId));

  const expenseIds = wanted('expense');
  if (expenseIds.size > 0) {
    for (const e of await listChurchFinanceDocs(ctx, 'expenses')) {
      if (!expenseIds.has(String(e.id))) continue;
      out.set(`expense:${e.id}`, {
        title: String(e.purpose || 'Expense request'),
        subtitle: e.expenseDate ? String(e.expenseDate) : null,
        amountMinor: num(e.amountMinor),
        currency: String(e.currency ?? 'TZS'),
        status: String(e.status),
        attachmentMediaId: e.attachmentMediaId ? String(e.attachmentMediaId) : null,
        missingAttachment: !e.attachmentMediaId,
        href: '/admin/finance/expenses',
      });
    }
  }

  const budgetIds = wanted('budget');
  if (budgetIds.size > 0) {
    for (const b of await listChurchFinanceDocs(ctx, 'budgets')) {
      if (!budgetIds.has(String(b.id))) continue;
      const lines = await budgetLinesOf(ctx.churchId, b);
      out.set(`budget:${b.id}`, {
        title: String(b.name),
        subtitle: `${b.periodKind} · ${b.periodKey}`,
        amountMinor: lines.reduce((s, l) => s + num(l.amountMinor), 0),
        currency: 'TZS',
        status: String(b.status),
        attachmentMediaId: null,
        missingAttachment: false,
        href: '/admin/finance/budgets',
      });
    }
  }

  const projectIds = wanted('project');
  if (projectIds.size > 0) {
    for (const p of await listChurchFinanceDocs(ctx, 'projects')) {
      if (!projectIds.has(String(p.id))) continue;
      out.set(`project:${p.id}`, {
        title: String(p.name),
        subtitle: p.purpose ? String(p.purpose).slice(0, 140) : String(p.code ?? ''),
        amountMinor: p.targetAmountMinor != null ? num(p.targetAmountMinor) : null,
        currency: String(p.currency ?? 'TZS'),
        status: String(p.status),
        attachmentMediaId: null,
        missingAttachment: false,
        href: `/admin/projects/${p.id}`,
      });
    }
  }

  const annIds = wanted('announcement');
  if (annIds.size > 0) {
    for (const a of await otherDocs(ctx, 'announcements')) {
      if (!annIds.has(String(a.id))) continue;
      out.set(`announcement:${a.id}`, {
        title: String(a.title ?? ''),
        subtitle: String(a.body ?? '').slice(0, 160),
        amountMinor: null,
        currency: null,
        status: String(a.status ?? ''),
        attachmentMediaId: null,
        missingAttachment: false,
        href: '/admin/messaging/announcements',
      });
    }
  }

  const pastIds = wanted('pastoral_content');
  if (pastIds.size > 0) {
    for (const p of await otherDocs(ctx, 'pastoral_contents')) {
      if (!pastIds.has(String(p.id))) continue;
      const media = Array.isArray(p.media) ? p.media : [];
      const first = media.find(
        (m) => m && typeof m === 'object' && (m as { mediaAssetId?: unknown }).mediaAssetId,
      ) as { mediaAssetId?: unknown } | undefined;
      out.set(`pastoral_content:${p.id}`, {
        title: String(p.title ?? ''),
        subtitle: p.summary ? String(p.summary).slice(0, 160) : String(p.contentType ?? ''),
        amountMinor: null,
        currency: null,
        status: String(p.status ?? ''),
        attachmentMediaId: first?.mediaAssetId
          ? String(first.mediaAssetId)
          : p.mediaAssetId
            ? String(p.mediaAssetId)
            : null,
        missingAttachment: false,
        href: '/admin/pastoral',
      });
    }
  }

  const apptIds = wanted('appointment_request');
  if (apptIds.size > 0) {
    const [requests, people, positions] = await Promise.all([
      otherDocs(ctx, 'appointment_requests'),
      otherDocs(ctx, 'people'),
      otherDocs(ctx, 'positions'),
    ]);
    const personName = new Map(people.map((p) => [String(p.id), String(p.displayName ?? '')]));
    const positionTitle = new Map(positions.map((p) => [String(p.id), String(p.title ?? '')]));
    for (const ar of requests) {
      if (!apptIds.has(String(ar.id))) continue;
      const name = personName.get(String(ar.personId));
      const title = positionTitle.get(String(ar.positionId));
      out.set(`appointment_request:${ar.id}`, {
        title: name && title ? `${name} → ${title}` : 'Leadership appointment nomination',
        subtitle: ar.reason ? String(ar.reason) : null,
        amountMinor: null,
        currency: null,
        status: String(ar.status ?? ''),
        attachmentMediaId: null,
        missingAttachment: false,
        href: '/admin/leadership/requests',
      });
    }
  }

  return out;
}

async function postedLines(ctx: Ctx, from?: string, to?: string) {
  const [journals, accounts] = await Promise.all([
    listChurchFinanceDocs(ctx, 'journals'),
    listChurchFinanceDocs(ctx, 'accounts'),
  ]);
  const accountById = new Map(accounts.map((a) => [String(a.id), a]));
  const rows: Array<{
    journal: Record<string, unknown>;
    line: Record<string, unknown>;
    account: Record<string, unknown>;
  }> = [];
  for (const journal of journals) {
    if (journal.status !== 'posted') continue;
    const day = String(journal.journalDate);
    if (from && day < from) continue;
    if (to && day > to) continue;
    for (const line of linesOf(journal)) {
      const account = accountById.get(String(line.accountId));
      if (!account) continue;
      rows.push({ journal, line, account });
    }
  }
  return { rows, accounts, journals };
}

export async function fundBalancesFromPostedTwigga(
  ctx: Ctx,
  from?: string,
  to?: string,
) {
  const [funds, journals] = await Promise.all([
    listChurchFinanceDocs(ctx, 'funds'),
    listChurchFinanceDocs(ctx, 'journals'),
  ]);
  const totals = new Map<string, { debitMinor: number; creditMinor: number; currency: string }>();
  for (const journal of journals) {
    if (journal.status !== 'posted') continue;
    const day = String(journal.journalDate);
    if (from && day < from) continue;
    if (to && day > to) continue;
    for (const line of linesOf(journal)) {
      if (!line.fundId) continue;
      const currency = String(line.currency ?? 'TZS');
      const key = `${line.fundId}|${currency}`;
      const current = totals.get(key) ?? { debitMinor: 0, creditMinor: 0, currency };
      current.debitMinor += num(line.debitMinor);
      current.creditMinor += num(line.creditMinor);
      totals.set(key, current);
    }
  }
  const out = [];
  for (const fund of funds.sort((a, b) => String(a.code).localeCompare(String(b.code)))) {
    const matches = [...totals.entries()].filter(([key]) => key.startsWith(`${fund.id}|`));
    if (matches.length === 0) {
      out.push({
        fundId: String(fund.id),
        code: String(fund.code),
        name: String(fund.name),
        fundType: String(fund.fundType),
        currency: 'TZS',
        debitMinor: 0,
        creditMinor: 0,
        netMinor: 0,
      });
      continue;
    }
    for (const [, total] of matches.sort((a, b) => a[1].currency.localeCompare(b[1].currency))) {
      out.push({
        fundId: String(fund.id),
        code: String(fund.code),
        name: String(fund.name),
        fundType: String(fund.fundType),
        currency: total.currency,
        debitMinor: total.debitMinor,
        creditMinor: total.creditMinor,
        netMinor: total.debitMinor - total.creditMinor,
      });
    }
  }
  return out;
}

export async function incomeExpenditureFromPostedTwigga(
  ctx: Ctx,
  from: string,
  to: string,
) {
  const { rows } = await postedLines(ctx, from, to);
  const grouped = new Map<string, {
    accountId: string;
    code: string;
    name: string;
    accountType: string;
    currency: string;
    debitMinor: number;
    creditMinor: number;
  }>();
  for (const { line, account } of rows) {
    const accountType = String(account.accountType);
    if (accountType !== 'income' && accountType !== 'expense') continue;
    const currency = String(line.currency ?? 'TZS');
    const key = `${account.id}|${currency}`;
    const current = grouped.get(key) ?? {
      accountId: String(account.id),
      code: String(account.code),
      name: String(account.name),
      accountType,
      currency,
      debitMinor: 0,
      creditMinor: 0,
    };
    current.debitMinor += num(line.debitMinor);
    current.creditMinor += num(line.creditMinor);
    grouped.set(key, current);
  }
  const lines = [...grouped.values()]
    .sort((a, b) => a.accountType.localeCompare(b.accountType) || a.code.localeCompare(b.code))
    .map((row) => ({
      ...row,
      amountMinor:
        row.accountType === 'income'
          ? row.creditMinor - row.debitMinor
          : row.debitMinor - row.creditMinor,
    }));
  const incomeMinor = lines
    .filter((l) => l.accountType === 'income')
    .reduce((s, l) => s + l.amountMinor, 0);
  const expenseMinor = lines
    .filter((l) => l.accountType === 'expense')
    .reduce((s, l) => s + l.amountMinor, 0);
  return {
    from,
    to,
    source: 'posted_journals' as const,
    lines,
    incomeMinor,
    expenseMinor,
    surplusMinor: incomeMinor - expenseMinor,
  };
}

export async function accountActivityFromPostedTwigga(
  ctx: Ctx,
  accountId: string,
  from: string,
  to: string,
) {
  const { rows } = await postedLines(ctx, from, to);
  const matched = rows
    .filter(({ line }) => String(line.accountId) === accountId)
    .sort((a, b) => {
      const date = String(a.journal.journalDate).localeCompare(String(b.journal.journalDate));
      if (date !== 0) return date;
      const entry = String(a.journal.entryNumber).localeCompare(String(b.journal.entryNumber));
      if (entry !== 0) return entry;
      return String(a.line.id).localeCompare(String(b.line.id));
    });
  let running = 0;
  const lines = matched.map(({ journal, line }) => {
    const debitMinor = num(line.debitMinor);
    const creditMinor = num(line.creditMinor);
    running += debitMinor - creditMinor;
    return {
      journalId: String(journal.id),
      entryNumber: String(journal.entryNumber),
      journalDate: String(journal.journalDate),
      memo: journal.memo ? String(journal.memo) : null,
      lineId: String(line.id),
      fundId: line.fundId ? String(line.fundId) : null,
      debitMinor,
      creditMinor,
      currency: String(line.currency ?? 'TZS'),
      runningBalanceMinor: running,
    };
  });
  return { accountId, from, to, lines, closingBalanceMinor: running };
}

export async function statementOfFinancialPositionTwigga(ctx: Ctx, asOf: string) {
  const { rows } = await postedLines(ctx, undefined, asOf);
  const grouped = new Map<string, {
    accountId: string;
    code: string;
    name: string;
    accountType: string;
    currency: string;
    debitMinor: number;
    creditMinor: number;
  }>();
  for (const { line, account } of rows) {
    const accountType = String(account.accountType);
    if (!['asset', 'liability', 'equity'].includes(accountType)) continue;
    const currency = String(line.currency ?? 'TZS');
    const key = `${account.id}|${currency}`;
    const current = grouped.get(key) ?? {
      accountId: String(account.id),
      code: String(account.code),
      name: String(account.name),
      accountType,
      currency,
      debitMinor: 0,
      creditMinor: 0,
    };
    current.debitMinor += num(line.debitMinor);
    current.creditMinor += num(line.creditMinor);
    grouped.set(key, current);
  }
  const lines = [...grouped.values()]
    .sort((a, b) => a.accountType.localeCompare(b.accountType) || a.code.localeCompare(b.code))
    .map((row) => ({
      accountId: row.accountId,
      code: row.code,
      name: row.name,
      accountType: row.accountType,
      currency: row.currency,
      balanceMinor:
        row.accountType === 'asset'
          ? row.debitMinor - row.creditMinor
          : row.creditMinor - row.debitMinor,
    }));
  const assetsMinor = lines.filter((l) => l.accountType === 'asset').reduce((s, l) => s + l.balanceMinor, 0);
  const liabilitiesMinor = lines.filter((l) => l.accountType === 'liability').reduce((s, l) => s + l.balanceMinor, 0);
  const equityMinor = lines.filter((l) => l.accountType === 'equity').reduce((s, l) => s + l.balanceMinor, 0);
  return {
    asOf,
    source: 'posted_journals' as const,
    lines,
    assetsMinor,
    liabilitiesMinor,
    equityMinor,
    balanced: assetsMinor === liabilitiesMinor + equityMinor,
  };
}

export async function cashFlowFromPostedTwigga(ctx: Ctx, from: string, to: string) {
  const ie = await incomeExpenditureFromPostedTwigga(ctx, from, to);
  const [{ rows }, financialAccounts] = await Promise.all([
    postedLines(ctx, from, to),
    listChurchFinanceDocs(ctx, 'financial_accounts'),
  ]);
  const cashAccounts = new Set(
    financialAccounts.map((fa) => String(fa.ledgerAccountId)),
  );
  const byCurrency = new Map<string, number>();
  for (const { line } of rows) {
    if (!cashAccounts.has(String(line.accountId))) continue;
    const currency = String(line.currency ?? 'TZS');
    byCurrency.set(
      currency,
      (byCurrency.get(currency) ?? 0) + num(line.debitMinor) - num(line.creditMinor),
    );
  }
  return {
    from,
    to,
    source: 'posted_journals' as const,
    operatingSurplusMinor: ie.surplusMinor,
    incomeMinor: ie.incomeMinor,
    expenseMinor: ie.expenseMinor,
    cashAndEquivalentsChange: [...byCurrency.entries()].map(([currency, netCashChangeMinor]) => ({
      currency,
      netCashChangeMinor,
    })),
    note: 'Simplified statement: operating surplus from posted income/expense; cash change from financial-account ledger lines. Not a full IAS 7 presentation.',
  };
}

export async function budgetVsActualFromPostedTwigga(
  ctx: Ctx,
  organisationalUnitId?: string,
) {
  let budgets = await listChurchFinanceDocs(ctx, 'budgets');
  if (organisationalUnitId) {
    budgets = budgets.filter(
      (b) => String(b.organisationalUnitId) === organisationalUnitId,
    );
  }
  const [{ rows }, accounts] = await Promise.all([
    postedLines(ctx),
    listChurchFinanceDocs(ctx, 'accounts'),
  ]);
  const accountById = new Map(accounts.map((a) => [String(a.id), a]));
  const out = [];
  for (const budget of budgets.sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
    const lines = await budgetLinesOf(ctx.churchId, budget);
    const mapped = [];
    let plannedMinor = 0;
    let actualMinor = 0;
    for (const line of lines) {
      const account = accountById.get(String(line.accountId));
      const planned = num(line.amountMinor);
      let actual = 0;
      for (const posted of rows) {
        if (String(posted.line.accountId) !== String(line.accountId)) continue;
        if (String(posted.account.accountType) !== 'expense') continue;
        const day = String(posted.journal.journalDate);
        if (budget.startsOn && day < String(budget.startsOn)) continue;
        if (budget.endsOn && day > String(budget.endsOn)) continue;
        actual += num(posted.line.debitMinor) - num(posted.line.creditMinor);
      }
      plannedMinor += planned;
      actualMinor += actual;
      mapped.push({
        accountId: String(line.accountId),
        accountCode: account ? String(account.code) : '',
        accountName: account ? String(account.name) : '',
        plannedMinor: planned,
        actualMinor: actual,
        varianceMinor: planned - actual,
      });
    }
    out.push({
      budgetId: String(budget.id),
      name: String(budget.name),
      periodKind: String(budget.periodKind),
      periodKey: String(budget.periodKey),
      organisationalUnitId: budget.organisationalUnitId
        ? String(budget.organisationalUnitId)
        : null,
      plannedMinor,
      actualMinor,
      varianceMinor: plannedMinor - actualMinor,
      lines: mapped,
    });
  }
  return out;
}

export async function projectFinancialReportTwigga(ctx: Ctx, projectId?: string) {
  const [projects, contributions, expenses] = await Promise.all([
    listChurchFinanceDocs(ctx, 'projects'),
    listChildFinanceDocs(ctx.churchId, 'project_contributions'),
    listChurchFinanceDocs(ctx, 'expenses'),
  ]);
  return projects
    .filter((p) => !projectId || String(p.id) === projectId)
    .sort((a, b) => String(a.code).localeCompare(String(b.code)))
    .map((p) => {
      const postedIncomeMinor = contributions
        .filter(
          (c) =>
            String(c.projectId) === String(p.id) &&
            c.status === 'posted' &&
            (!c.churchId || String(c.churchId) === ctx.churchId),
        )
        .reduce((s, c) => s + num(c.amountMinor), 0);
      const postedExpenseMinor = expenses
        .filter((e) => String(e.projectId) === String(p.id) && e.status === 'posted')
        .reduce((s, e) => s + num(e.amountMinor), 0);
      return {
        projectId: String(p.id),
        code: String(p.code),
        name: String(p.name),
        status: String(p.status),
        currency: String(p.currency ?? 'TZS'),
        targetAmountMinor: p.targetAmountMinor != null ? num(p.targetAmountMinor) : null,
        organisationalUnitId: p.organisationalUnitId
          ? String(p.organisationalUnitId)
          : null,
        postedIncomeMinor,
        postedExpenseMinor,
        netMinor: postedIncomeMinor - postedExpenseMinor,
      };
    });
}

function assertCanManageSuppliers(ctx: Ctx) {
  if (!can(ctx, 'disbursements:request') && !can(ctx, 'projects:write')) {
    throw forbidden();
  }
}

export async function listSuppliersTwigga(ctx: Ctx, limit = 100) {
  assertCanManageSuppliers(ctx);
  const rows = (await listChurchFinanceDocs(ctx, 'suppliers'))
    .sort((a, b) => String(a.code).localeCompare(String(b.code)))
    .slice(0, limit);
  return {
    data: rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      contactName: r.contactName ?? null,
      phone: r.phone ?? null,
      email: r.email ?? null,
      status: String(r.status),
    })),
  };
}

export async function createSupplierTwigga(
  ctx: Ctx,
  body: {
    code: string;
    name: string;
    contactName?: string;
    phone?: string;
    email?: string;
  },
) {
  assertCanManageSuppliers(ctx);
  const existing = (await listChurchFinanceDocs(ctx, 'suppliers')).some(
    (s) => String(s.code) === body.code,
  );
  if (existing) throw conflict('Supplier code already exists.');
  const id = newId();
  await saveChurchFinanceDoc(ctx, 'suppliers', {
    id,
    churchId: ctx.churchId,
    code: body.code,
    name: body.name,
    contactName: body.contactName ?? null,
    phone: body.phone ?? null,
    email: body.email ?? null,
    status: 'active',
    ...auditStamp(ctx),
  });
  return { id, ...body, status: 'active' as const };
}

export async function createSupplierInvoiceTwigga(
  ctx: Ctx,
  body: {
    supplierId: string;
    invoiceNumber: string;
    invoiceDate: string;
    amountMinor: number;
    currency?: string;
    expenseId?: string;
    attachmentMediaId?: string;
  },
) {
  assertCanManageSuppliers(ctx);
  const supplier = await getChurchFinanceDoc(ctx, 'suppliers', body.supplierId);
  if (!supplier) throw notFound();
  if (body.amountMinor <= 0) {
    throw validationFailed([
      { field: 'amountMinor', code: 'invalid', message: 'amountMinor must be positive' },
    ]);
  }
  const id = newId();
  await saveChurchFinanceDoc(ctx, 'supplier_invoices', {
    id,
    churchId: ctx.churchId,
    supplierId: body.supplierId,
    expenseId: body.expenseId ?? null,
    invoiceNumber: body.invoiceNumber,
    invoiceDate: body.invoiceDate,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    status: body.expenseId ? 'linked' : 'open',
    attachmentMediaId: body.attachmentMediaId ?? null,
    ...auditStamp(ctx),
  });
  return { id, ...body, status: body.expenseId ? 'linked' : 'open' };
}

export async function listSupplierInvoicesTwigga(
  ctx: Ctx,
  supplierId?: string,
  limit = 50,
) {
  assertCanManageSuppliers(ctx);
  let rows = await listChurchFinanceDocs(ctx, 'supplier_invoices');
  if (supplierId) rows = rows.filter((r) => String(r.supplierId) === supplierId);
  rows = rows
    .sort((a, b) => String(b.invoiceDate).localeCompare(String(a.invoiceDate)))
    .slice(0, limit);
  return {
    data: rows.map((r) => ({
      id: String(r.id),
      supplierId: String(r.supplierId),
      expenseId: r.expenseId ?? null,
      invoiceNumber: String(r.invoiceNumber),
      invoiceDate: String(r.invoiceDate),
      amountMinor: num(r.amountMinor),
      currency: String(r.currency ?? 'TZS'),
      status: String(r.status),
      attachmentMediaId: r.attachmentMediaId ?? null,
    })),
  };
}

function pick(row: Record<string, string>, keys: string[]): string | undefined {
  const lower = Object.fromEntries(
    Object.entries(row).map(([k, v]) => [k.toLowerCase().replace(/\s+/g, ''), v]),
  );
  for (const key of keys) {
    const v = lower[key.toLowerCase().replace(/\s+/g, '')];
    if (v != null && String(v).trim()) return String(v).trim();
  }
  return undefined;
}

function parseAmountMinor(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').replace(/\s/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  if (cleaned.includes('.')) return Math.round(n * 100);
  return Math.trunc(n);
}

function normalizeDate(raw: string): string | null {
  const t = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) {
    const d = m[1]!.padStart(2, '0');
    const mo = m[2]!.padStart(2, '0');
    return `${m[3]}-${mo}-${d}`;
  }
  return null;
}

async function matchedJournalLineIds(ctx: Ctx) {
  const imports = await listChurchFinanceDocs(ctx, 'bank_statement_imports');
  const ids = new Set<string>();
  for (const imp of imports) {
    const lines = Array.isArray(imp.lines) ? imp.lines : [];
    for (const line of lines) {
      if (!line || typeof line !== 'object') continue;
      const row = line as Record<string, unknown>;
      if (row.deletedAt || !row.matchedJournalLineId) continue;
      ids.add(String(row.matchedJournalLineId));
    }
  }
  return ids;
}

async function findMatchingJournalLineTwigga(
  ctx: Ctx,
  ledgerAccountId: string,
  opts: { lineDate: string; amountMinor: number },
  alreadyMatched: Set<string>,
): Promise<string | null> {
  const abs = Math.abs(opts.amountMinor);
  const journals = await listChurchFinanceDocs(ctx, 'journals');
  const candidates: string[] = [];
  for (const journal of journals) {
    if (journal.status !== 'posted') continue;
    if (String(journal.journalDate) !== opts.lineDate) continue;
    for (const line of linesOf(journal)) {
      if (String(line.accountId) !== ledgerAccountId) continue;
      const debit = num(line.debitMinor);
      const credit = num(line.creditMinor);
      const matches =
        (debit === abs && credit === 0) || (credit === abs && debit === 0);
      if (!matches) continue;
      const id = String(line.id);
      if (alreadyMatched.has(id)) continue;
      candidates.push(id);
    }
  }
  candidates.sort();
  return candidates[0] ?? null;
}

export async function importBankStatementCsvTwigga(
  ctx: Ctx,
  body: {
    financialAccountId: string;
    csvText: string;
    fileName?: string;
    reconciliationId?: string;
    currency?: 'TZS' | 'USD' | 'EUR';
  },
) {
  assertCanWriteReconciliations(ctx);
  const fa = await getFinancialAccountTwigga(ctx, body.financialAccountId);
  if (!fa) throw notFound();
  if (body.reconciliationId) {
    const recon = await getAccountReconciliationTwigga(ctx, body.reconciliationId);
    if (!recon) throw notFound();
    if (String(recon.financialAccountId) !== body.financialAccountId) {
      throw validationFailed([
        {
          field: 'reconciliationId',
          code: 'invalid',
          message: 'reconciliationId must belong to the same financial account',
        },
      ]);
    }
  }
  const rows = parseCsv(body.csvText);
  if (rows.length === 0) {
    throw validationFailed([
      {
        field: 'csvText',
        code: 'empty',
        message: 'CSV must include a header row and at least one data row',
      },
    ]);
  }
  const importId = newId();
  const stamp = auditStamp(ctx);
  const seenKeys = new Set<string>();
  let matchedCount = 0;
  let duplicateCount = 0;
  let unmatchedCount = 0;
  const currency = body.currency ?? (fa.currency as 'TZS') ?? 'TZS';
  const alreadyMatched = await matchedJournalLineIds(ctx);
  const lines: Record<string, unknown>[] = [];

  for (const row of rows) {
    const dateRaw = pick(row, ['date', 'transactiondate', 'valuedate', 'posted']);
    const amountRaw = pick(row, ['amount', 'amountminor', 'value', 'credit', 'debit']);
    const description = pick(row, ['description', 'narration', 'details', 'memo']) ?? null;
    const reference = pick(row, ['reference', 'ref', 'cheque', 'transactionid']) ?? null;
    const externalId = pick(row, ['id', 'externalid', 'txid']) ?? null;
    if (!dateRaw || !amountRaw) continue;
    const lineDate = normalizeDate(dateRaw);
    let amountMinor = parseAmountMinor(amountRaw);
    if (amountMinor === null) continue;
    const debitRaw = pick(row, ['debit', 'withdrawal']);
    const creditRaw = pick(row, ['credit', 'deposit']);
    if (debitRaw && !pick(row, ['amount'])) {
      const d = parseAmountMinor(debitRaw);
      if (d != null) amountMinor = -Math.abs(d);
    } else if (creditRaw && !pick(row, ['amount'])) {
      const c = parseAmountMinor(creditRaw);
      if (c != null) amountMinor = Math.abs(c);
    }
    if (!lineDate || amountMinor === null) continue;
    const dupKey =
      externalId ?? `${lineDate}|${amountMinor}|${reference ?? ''}|${description ?? ''}`;
    const isDuplicate = seenKeys.has(dupKey);
    seenKeys.add(dupKey);
    if (isDuplicate) duplicateCount += 1;
    const match = isDuplicate
      ? null
      : await findMatchingJournalLineTwigga(
          ctx,
          String(fa.ledgerAccountId),
          { lineDate, amountMinor },
          alreadyMatched,
        );
    if (match) alreadyMatched.add(match);
    lines.push({
      id: newId(),
      importId,
      lineDate,
      description,
      reference,
      amountMinor,
      currency,
      externalId,
      matchStatus: match ? 'matched' : 'unmatched',
      matchedJournalLineId: match,
      isDuplicate,
      ...stamp,
    });
    if (match) matchedCount += 1;
    else if (!isDuplicate) unmatchedCount += 1;
  }

  await saveChurchFinanceDoc(ctx, 'bank_statement_imports', {
    id: importId,
    churchId: ctx.churchId,
    financialAccountId: body.financialAccountId,
    reconciliationId: body.reconciliationId ?? null,
    fileName: body.fileName ?? null,
    rowCount: rows.length,
    matchedCount,
    unmatchedCount,
    duplicateCount,
    status: 'matched',
    lines,
    ...stamp,
  });
  return getBankStatementImportTwigga(ctx, importId);
}

export async function getBankStatementImportTwigga(ctx: Ctx, id: string) {
  assertCanWriteReconciliations(ctx);
  const imp = await getChurchFinanceDoc(ctx, 'bank_statement_imports', id);
  if (!imp) throw notFound();
  const lines = Array.isArray(imp.lines) ? imp.lines : [];
  return {
    id: String(imp.id),
    financialAccountId: String(imp.financialAccountId),
    reconciliationId: imp.reconciliationId ?? null,
    fileName: imp.fileName ?? null,
    rowCount: num(imp.rowCount),
    matchedCount: num(imp.matchedCount),
    unmatchedCount: num(imp.unmatchedCount),
    duplicateCount: num(imp.duplicateCount),
    status: String(imp.status),
    liveBankFeed: false as const,
    lines: lines
      .filter((l): l is Record<string, unknown> => !!l && typeof l === 'object')
      .filter((l) => !l.deletedAt)
      .map((l) => ({
        id: String(l.id),
        lineDate: String(l.lineDate),
        description: l.description ?? null,
        reference: l.reference ?? null,
        amountMinor: num(l.amountMinor),
        currency: String(l.currency ?? 'TZS'),
        matchStatus: String(l.matchStatus),
        matchedJournalLineId: l.matchedJournalLineId ?? null,
        isDuplicate: Boolean(l.isDuplicate),
      })),
  };
}

export async function approveAccountReconciliationTwigga(
  ctx: Ctx,
  reconciliationId: string,
) {
  assertCanWriteReconciliations(ctx);
  const row = await getAccountReconciliationTwigga(ctx, reconciliationId);
  if (!row) throw notFound();
  if (row.status !== 'completed') {
    throw conflict('Only completed reconciliations can be approved.');
  }
  if (row.approvedAt) {
    throw conflict('Reconciliation is already approved.');
  }
  if (row.completedBy && row.completedBy === ctx.actor.userAccountId) {
    throw conflict('Completer cannot also approve the reconciliation (SoD).');
  }
  await patchChurchFinanceDoc(ctx, 'account_reconciliations', reconciliationId, {
    approvedAt: new Date().toISOString(),
    approvedByUserId: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  return getAccountReconciliationTwigga(ctx, reconciliationId);
}

const EXPORT_ROW_CAP = 5000;

export async function exportFinanceOfferingRowsTwigga(
  ctx: Ctx,
  from: string,
  to: string,
) {
  return (await listChurchFinanceDocs(ctx, 'offerings'))
    .filter((o) => String(o.serviceDate) >= from && String(o.serviceDate) <= to)
    .sort((a, b) => String(a.serviceDate).localeCompare(String(b.serviceDate)))
    .slice(0, EXPORT_ROW_CAP)
    .map((o) => ({
      id: String(o.id),
      serviceDate: String(o.serviceDate),
      amountMinor: num(o.amountMinor),
      currency: String(o.currency ?? 'TZS'),
      status: String(o.status),
      fundId: o.fundId ?? null,
      categoryId: o.categoryId ?? null,
      financialAccountId: o.financialAccountId ?? null,
      paymentMethod: o.paymentMethod ?? null,
      reference: o.reference ?? null,
      journalId: o.journalId ?? null,
      personId: o.personId ?? null,
    }));
}

export async function exportFinanceExpenseRowsTwigga(
  ctx: Ctx,
  from: string,
  to: string,
) {
  return (await listChurchFinanceDocs(ctx, 'expenses'))
    .filter((e) => String(e.expenseDate) >= from && String(e.expenseDate) <= to)
    .sort((a, b) => String(a.expenseDate).localeCompare(String(b.expenseDate)))
    .slice(0, EXPORT_ROW_CAP)
    .map((e) => ({
      id: String(e.id),
      expenseDate: String(e.expenseDate),
      amountMinor: num(e.amountMinor),
      currency: String(e.currency ?? 'TZS'),
      status: String(e.status),
      purpose: e.purpose ?? null,
      fundId: e.fundId ?? null,
      categoryId: e.categoryId ?? null,
      financialAccountId: e.financialAccountId ?? null,
      paymentMethod: e.paymentMethod ?? null,
      paymentReference: e.paymentReference ?? null,
      journalId: e.journalId ?? null,
      organisationalUnitId: e.organisationalUnitId ?? null,
    }));
}

export async function exportFinanceJournalRowsTwigga(
  ctx: Ctx,
  from: string,
  to: string,
) {
  const [journals, accounts] = await Promise.all([
    listChurchFinanceDocs(ctx, 'journals'),
    listChurchFinanceDocs(ctx, 'accounts'),
  ]);
  const accountById = new Map(accounts.map((a) => [String(a.id), a]));
  const rows = [];
  for (const journal of journals) {
    const day = String(journal.journalDate);
    if (day < from || day > to) continue;
    for (const line of linesOf(journal)) {
      const account = accountById.get(String(line.accountId));
      rows.push({
        journalId: String(journal.id),
        entryNumber: String(journal.entryNumber),
        journalDate: day,
        journalStatus: String(journal.status),
        journalMemo: journal.memo ?? null,
        lineId: String(line.id),
        accountCode: account ? String(account.code) : '',
        accountName: account ? String(account.name) : '',
        accountType: account ? String(account.accountType) : '',
        fundId: line.fundId ?? null,
        debitMinor: num(line.debitMinor),
        creditMinor: num(line.creditMinor),
        currency: String(line.currency ?? 'TZS'),
        lineMemo: line.memo ?? null,
      });
    }
  }
  return rows
    .sort((a, b) => {
      const date = a.journalDate.localeCompare(b.journalDate);
      if (date !== 0) return date;
      const entry = a.entryNumber.localeCompare(b.entryNumber);
      if (entry !== 0) return entry;
      return a.lineId.localeCompare(b.lineId);
    })
    .slice(0, EXPORT_ROW_CAP);
}

export async function exportFinancePledgeRowsTwigga(
  ctx: Ctx,
  from: string,
  to: string,
) {
  return (await listChurchFinanceDocs(ctx, 'pledges'))
    .filter((p) => {
      const due = p.dueOn
        ? String(p.dueOn)
        : String(p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt).slice(0, 10);
      return due >= from && due <= to;
    })
    .sort((a, b) => String(a.dueOn ?? '').localeCompare(String(b.dueOn ?? '')))
    .slice(0, EXPORT_ROW_CAP)
    .map((p) => ({
      id: String(p.id),
      dueOn: p.dueOn ?? null,
      amountMinor: num(p.amountMinor),
      currency: String(p.currency ?? 'TZS'),
      status: String(p.status),
      fundId: p.fundId ?? null,
      personId: p.personId ?? null,
      householdId: p.householdId ?? null,
      createdAt: p.createdAt,
    }));
}

export async function exportFinancePartnershipContributionRowsTwigga(
  ctx: Ctx,
  from: string,
  to: string,
) {
  const [contributions, partnerships] = await Promise.all([
    otherDocs(ctx, 'partnership_contributions'),
    otherDocs(ctx, 'ministry_partnerships'),
  ]);
  const byId = new Map(partnerships.map((p) => [String(p.id), p]));
  return contributions
    .filter(
      (c) =>
        c.status === 'verified' &&
        String(c.paidOn) >= from &&
        String(c.paidOn) <= to &&
        byId.has(String(c.partnershipId)),
    )
    .sort((a, b) => String(a.paidOn).localeCompare(String(b.paidOn)))
    .slice(0, EXPORT_ROW_CAP)
    .map((c) => {
      const partnership = byId.get(String(c.partnershipId));
      return {
        id: String(c.id),
        partnershipId: String(c.partnershipId),
        organisationalUnitId: partnership?.organisationalUnitId ?? null,
        paidOn: String(c.paidOn),
        amountMinor: num(c.amountMinor),
        currency: String(c.currency ?? 'TZS'),
        status: String(c.status),
        paymentMethod: c.paymentMethod ?? null,
        journalId: c.journalId ?? null,
        dueItemId: c.dueItemId ?? null,
        source: c.source ?? null,
      };
    });
}

export async function exportFinanceTrialBalanceRowsTwigga(
  ctx: Ctx,
  from: string,
  to: string,
) {
  const report = await trialBalanceTwigga(ctx, from, to);
  return report.lines.slice(0, EXPORT_ROW_CAP).map((l) => ({
    accountCode: l.code,
    accountName: l.name,
    accountType: l.accountType,
    currency: l.currency,
    debitMinor: l.debitMinor,
    creditMinor: l.creditMinor,
  }));
}

export async function countFinanceExportPreviewTwigga(
  ctx: Ctx,
  kind: string,
  from?: string,
  to?: string,
) {
  if (kind === 'finance_expenses') {
    return (await listChurchFinanceDocs(ctx, 'expenses')).filter((e) => {
      if (from && String(e.expenseDate) < from) return false;
      if (to && String(e.expenseDate) > to) return false;
      return true;
    }).length;
  }
  if (kind === 'finance_journals') {
    let count = 0;
    for (const journal of await listChurchFinanceDocs(ctx, 'journals')) {
      const day = String(journal.journalDate);
      if (from && day < from) continue;
      if (to && day > to) continue;
      count += linesOf(journal).length;
    }
    return count;
  }
  if (kind === 'finance_pledges') {
    return (await listChurchFinanceDocs(ctx, 'pledges')).filter((p) => {
      const due = p.dueOn
        ? String(p.dueOn)
        : String(p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt).slice(0, 10);
      if (from && due < from) return false;
      if (to && due > to) return false;
      return true;
    }).length;
  }
  if (kind === 'finance_trial_balance') {
    if (!from || !to) return 0;
    return (await exportFinanceTrialBalanceRowsTwigga(ctx, from, to)).length;
  }
  if (kind === 'finance_partnership_contributions') {
    return (await otherDocs(ctx, 'partnership_contributions')).filter((c) => {
      if (c.status !== 'verified') return false;
      if (from && String(c.paidOn) < from) return false;
      if (to && String(c.paidOn) > to) return false;
      return true;
    }).length;
  }
  return (await listChurchFinanceDocs(ctx, 'offerings')).filter((o) => {
    if (from && String(o.serviceDate) < from) return false;
    if (to && String(o.serviceDate) > to) return false;
    return true;
  }).length;
}

export async function countFinanceWorkflowTwigga(ctx: Ctx) {
  const userId = ctx.actor.userAccountId;
  const [offerings, expenses] = await Promise.all([
    listChurchFinanceDocs(ctx, 'offerings'),
    listChurchFinanceDocs(ctx, 'expenses'),
  ]);
  const offeringsAwaitingMyVerification = can(ctx, 'offerings:verify')
    ? offerings.filter(
        (o) =>
          o.status === 'recorded' &&
          (!o.createdBy || String(o.createdBy) !== userId),
      ).length
    : 0;
  const myRejectedOfferings = offerings.filter(
    (o) => String(o.createdBy) === userId && o.status === 'rejected',
  ).length;
  let readyToSettleCount = 0;
  if (can(ctx, 'disbursements:pay')) {
    readyToSettleCount += expenses.filter(
      (e) => e.status === 'approved' && !e.journalId,
    ).length;
  }
  if (can(ctx, 'offerings:write')) {
    readyToSettleCount += offerings.filter(
      (o) => o.status === 'verified' && !o.journalId,
    ).length;
  }
  return {
    offeringsAwaitingMyVerification,
    myRejectedOfferings,
    readyToSettleCount,
  };
}

void getChildFinanceDoc;
void patchChildFinanceDoc;
void twiggaGetDocument;
void saveChildFinanceDoc;
