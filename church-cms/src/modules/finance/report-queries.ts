import { sql } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';

function rowsOf(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) return result as Record<string, unknown>[];
  if (result && typeof result === 'object' && 'rows' in result) {
    return (result as { rows: Record<string, unknown>[] }).rows ?? [];
  }
  return [];
}

function dateFilterSql(from?: string, to?: string) {
  if (from && to) return sql`AND j.journal_date >= ${from} AND j.journal_date <= ${to}`;
  if (from) return sql`AND j.journal_date >= ${from}`;
  if (to) return sql`AND j.journal_date <= ${to}`;
  return sql``;
}

/** Fund nets from posted journal lines (official totals). */
export async function fundBalancesFromPosted(
  db: Db,
  ctx: Ctx,
  from?: string,
  to?: string,
) {
  const result = await db.execute(sql`
    SELECT f.id AS "fundId", f.code, f.name, f.fund_type AS "fundType",
           jl.currency,
           coalesce(sum(jl.debit_minor), 0)::bigint AS "debitMinor",
           coalesce(sum(jl.credit_minor), 0)::bigint AS "creditMinor"
    FROM funds f
    LEFT JOIN journal_lines jl ON jl.fund_id = f.id AND jl.deleted_at IS NULL
    LEFT JOIN journals j ON j.id = jl.journal_id
      AND j.church_id = ${ctx.churchId}::uuid
      AND j.status = 'posted'
      AND j.deleted_at IS NULL
      ${dateFilterSql(from, to)}
    WHERE f.church_id = ${ctx.churchId}::uuid
      AND f.deleted_at IS NULL
    GROUP BY f.id, f.code, f.name, f.fund_type, jl.currency
    ORDER BY f.code, jl.currency
  `);

  return rowsOf(result).map((r) => {
    const debitMinor = Number(r.debitMinor ?? 0);
    const creditMinor = Number(r.creditMinor ?? 0);
    return {
      fundId: String(r.fundId),
      code: String(r.code),
      name: String(r.name),
      fundType: String(r.fundType),
      currency: String(r.currency ?? 'TZS'),
      debitMinor,
      creditMinor,
      netMinor: debitMinor - creditMinor,
    };
  });
}

/** Income & expenditure statement lines from posted journals. */
export async function incomeExpenditureFromPosted(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  const result = await db.execute(sql`
    SELECT a.id AS "accountId", a.code, a.name, a.account_type AS "accountType",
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
      AND j.journal_date >= ${from}
      AND j.journal_date <= ${to}
    GROUP BY a.id, a.code, a.name, a.account_type, jl.currency
    ORDER BY a.account_type, a.code, jl.currency
  `);

  const lines = rowsOf(result).map((r) => {
    const debitMinor = Number(r.debitMinor ?? 0);
    const creditMinor = Number(r.creditMinor ?? 0);
    const accountType = String(r.accountType);
    const amountMinor =
      accountType === 'income' ? creditMinor - debitMinor : debitMinor - creditMinor;
    return {
      accountId: String(r.accountId),
      code: String(r.code),
      name: String(r.name),
      accountType,
      currency: String(r.currency ?? 'TZS'),
      amountMinor,
    };
  });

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

/** General ledger / account activity for one account in a period. */
export async function accountActivityFromPosted(
  db: Db,
  ctx: Ctx,
  accountId: string,
  from: string,
  to: string,
) {
  const result = await db.execute(sql`
    SELECT j.id AS "journalId", j.entry_number AS "entryNumber", j.journal_date AS "journalDate",
           j.memo, jl.id AS "lineId", jl.fund_id AS "fundId",
           jl.debit_minor AS "debitMinor", jl.credit_minor AS "creditMinor", jl.currency
    FROM journal_lines jl
    JOIN journals j ON j.id = jl.journal_id
    WHERE j.church_id = ${ctx.churchId}::uuid
      AND j.status = 'posted'
      AND j.deleted_at IS NULL
      AND jl.deleted_at IS NULL
      AND jl.account_id = ${accountId}::uuid
      AND j.journal_date >= ${from}
      AND j.journal_date <= ${to}
    ORDER BY j.journal_date, j.entry_number, jl.id
  `);

  let running = 0;
  const lines = rowsOf(result).map((r) => {
    const debitMinor = Number(r.debitMinor ?? 0);
    const creditMinor = Number(r.creditMinor ?? 0);
    running += debitMinor - creditMinor;
    return {
      journalId: String(r.journalId),
      entryNumber: String(r.entryNumber),
      journalDate: String(r.journalDate),
      memo: r.memo ? String(r.memo) : null,
      lineId: String(r.lineId),
      fundId: r.fundId ? String(r.fundId) : null,
      debitMinor,
      creditMinor,
      currency: String(r.currency ?? 'TZS'),
      runningBalanceMinor: running,
    };
  });

  return { accountId, from, to, lines, closingBalanceMinor: running };
}

/** Statement of Financial Position from posted asset/liability/equity balances. */
export async function statementOfFinancialPosition(
  db: Db,
  ctx: Ctx,
  asOf: string,
) {
  const result = await db.execute(sql`
    SELECT a.id AS "accountId", a.code, a.name, a.account_type AS "accountType",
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
      AND a.account_type IN ('asset', 'liability', 'equity')
      AND j.journal_date <= ${asOf}
    GROUP BY a.id, a.code, a.name, a.account_type, jl.currency
    ORDER BY a.account_type, a.code, jl.currency
  `);

  const lines = rowsOf(result).map((r) => {
    const debitMinor = Number(r.debitMinor ?? 0);
    const creditMinor = Number(r.creditMinor ?? 0);
    const accountType = String(r.accountType);
    const balanceMinor =
      accountType === 'asset' ? debitMinor - creditMinor : creditMinor - debitMinor;
    return {
      accountId: String(r.accountId),
      code: String(r.code),
      name: String(r.name),
      accountType,
      currency: String(r.currency ?? 'TZS'),
      balanceMinor,
    };
  });

  const assetsMinor = lines
    .filter((l) => l.accountType === 'asset')
    .reduce((s, l) => s + l.balanceMinor, 0);
  const liabilitiesMinor = lines
    .filter((l) => l.accountType === 'liability')
    .reduce((s, l) => s + l.balanceMinor, 0);
  const equityMinor = lines
    .filter((l) => l.accountType === 'equity')
    .reduce((s, l) => s + l.balanceMinor, 0);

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

/**
 * Simplified cash flow: operating surplus from posted income/expense,
 * plus net change on asset accounts tagged as bank/cash via financial_accounts.
 */
export async function cashFlowFromPosted(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  const ie = await incomeExpenditureFromPosted(db, ctx, from, to);

  const cashResult = await db.execute(sql`
    SELECT jl.currency,
           coalesce(sum(jl.debit_minor), 0)::bigint - coalesce(sum(jl.credit_minor), 0)::bigint AS "netMinor"
    FROM journal_lines jl
    JOIN journals j ON j.id = jl.journal_id
    JOIN financial_accounts fa ON fa.ledger_account_id = jl.account_id
      AND fa.church_id = ${ctx.churchId}::uuid
      AND fa.deleted_at IS NULL
    WHERE j.church_id = ${ctx.churchId}::uuid
      AND j.status = 'posted'
      AND j.deleted_at IS NULL
      AND jl.deleted_at IS NULL
      AND j.journal_date >= ${from}
      AND j.journal_date <= ${to}
    GROUP BY jl.currency
  `);

  const cashLines = rowsOf(cashResult).map((r) => ({
    currency: String(r.currency ?? 'TZS'),
    netCashChangeMinor: Number(r.netMinor ?? 0),
  }));

  return {
    from,
    to,
    source: 'posted_journals' as const,
    operatingSurplusMinor: ie.surplusMinor,
    incomeMinor: ie.incomeMinor,
    expenseMinor: ie.expenseMinor,
    cashAndEquivalentsChange: cashLines,
    note: 'Simplified statement: operating surplus from posted income/expense; cash change from financial-account ledger lines. Not a full IAS 7 presentation.',
  };
}

/** Budget planned vs posted actuals by budget line account. */
export async function budgetVsActualFromPosted(
  db: Db,
  ctx: Ctx,
  organisationalUnitId?: string,
) {
  const unitFilter = organisationalUnitId
    ? sql`AND b.organisational_unit_id = ${organisationalUnitId}::uuid`
    : sql``;

  const result = await db.execute(sql`
    SELECT b.id AS "budgetId", b.name, b.period_kind AS "periodKind", b.period_key AS "periodKey",
           b.organisational_unit_id AS "organisationalUnitId",
           b.starts_on AS "startsOn", b.ends_on AS "endsOn",
           bl.account_id AS "accountId", a.code AS "accountCode", a.name AS "accountName",
           bl.amount_minor AS "plannedMinor",
           coalesce((
             SELECT sum(jl.debit_minor) - sum(jl.credit_minor)
             FROM journal_lines jl
             JOIN journals j ON j.id = jl.journal_id
             JOIN accounts acc ON acc.id = jl.account_id
             WHERE j.church_id = ${ctx.churchId}::uuid
               AND j.status = 'posted'
               AND j.deleted_at IS NULL
               AND jl.deleted_at IS NULL
               AND jl.account_id = bl.account_id
               AND acc.account_type = 'expense'
               AND (b.starts_on IS NULL OR j.journal_date >= b.starts_on)
               AND (b.ends_on IS NULL OR j.journal_date <= b.ends_on)
           ), 0)::bigint AS "actualMinor"
    FROM budgets b
    JOIN budget_lines bl ON bl.budget_id = b.id AND bl.deleted_at IS NULL
    JOIN accounts a ON a.id = bl.account_id
    WHERE b.church_id = ${ctx.churchId}::uuid
      AND b.deleted_at IS NULL
      ${unitFilter}
    ORDER BY b.name, a.code
  `);

  const byBudget = new Map<
    string,
    {
      budgetId: string;
      name: string;
      periodKind: string;
      periodKey: string;
      organisationalUnitId: string | null;
      plannedMinor: number;
      actualMinor: number;
      lines: Array<{
        accountId: string;
        accountCode: string;
        accountName: string;
        plannedMinor: number;
        actualMinor: number;
        varianceMinor: number;
      }>;
    }
  >();

  for (const r of rowsOf(result)) {
    const budgetId = String(r.budgetId);
    const plannedMinor = Number(r.plannedMinor ?? 0);
    const actualMinor = Number(r.actualMinor ?? 0);
    let budget = byBudget.get(budgetId);
    if (!budget) {
      budget = {
        budgetId,
        name: String(r.name),
        periodKind: String(r.periodKind),
        periodKey: String(r.periodKey),
        organisationalUnitId: r.organisationalUnitId
          ? String(r.organisationalUnitId)
          : null,
        plannedMinor: 0,
        actualMinor: 0,
        lines: [],
      };
      byBudget.set(budgetId, budget);
    }
    budget.plannedMinor += plannedMinor;
    budget.actualMinor += actualMinor;
    budget.lines.push({
      accountId: String(r.accountId),
      accountCode: String(r.accountCode),
      accountName: String(r.accountName),
      plannedMinor,
      actualMinor,
      varianceMinor: plannedMinor - actualMinor,
    });
  }

  return [...byBudget.values()].map((b) => ({
    ...b,
    varianceMinor: b.plannedMinor - b.actualMinor,
  }));
}

/** Project financial summary from posted contributions vs posted expenses. */
export async function projectFinancialReport(db: Db, ctx: Ctx, projectId?: string) {
  const projectFilter = projectId
    ? sql`AND p.id = ${projectId}::uuid`
    : sql``;

  const result = await db.execute(sql`
    SELECT p.id AS "projectId", p.code, p.name, p.status, p.currency,
           p.target_amount_minor AS "targetAmountMinor",
           p.organisational_unit_id AS "organisationalUnitId",
           coalesce((
             SELECT sum(pc.amount_minor) FROM project_contributions pc
             WHERE pc.project_id = p.id AND pc.status = 'posted' AND pc.deleted_at IS NULL
           ), 0)::bigint AS "postedIncomeMinor",
           coalesce((
             SELECT sum(e.amount_minor) FROM expenses e
             WHERE e.project_id = p.id AND e.status = 'posted' AND e.deleted_at IS NULL
           ), 0)::bigint AS "postedExpenseMinor"
    FROM projects p
    WHERE p.church_id = ${ctx.churchId}::uuid
      AND p.deleted_at IS NULL
      ${projectFilter}
    ORDER BY p.code
  `);

  return rowsOf(result).map((r) => {
    const postedIncomeMinor = Number(r.postedIncomeMinor ?? 0);
    const postedExpenseMinor = Number(r.postedExpenseMinor ?? 0);
    return {
      projectId: String(r.projectId),
      code: String(r.code),
      name: String(r.name),
      status: String(r.status),
      currency: String(r.currency ?? 'TZS'),
      targetAmountMinor: r.targetAmountMinor != null ? Number(r.targetAmountMinor) : null,
      organisationalUnitId: r.organisationalUnitId
        ? String(r.organisationalUnitId)
        : null,
      postedIncomeMinor,
      postedExpenseMinor,
      netMinor: postedIncomeMinor - postedExpenseMinor,
    };
  });
}
