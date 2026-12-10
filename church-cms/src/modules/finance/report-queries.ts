import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';

/** Fund nets from posted journal lines (official totals). */
export async function fundBalancesFromPosted(
  db: Db,
  ctx: Ctx,
  from?: string,
  to?: string,
) {
  
    const ops = await import('./ops-twigga');
    return ops.fundBalancesFromPostedTwigga(ctx, from, to);
}

/** Income & expenditure statement lines from posted journals. */
export async function incomeExpenditureFromPosted(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  
    const ops = await import('./ops-twigga');
    return ops.incomeExpenditureFromPostedTwigga(ctx, from, to);
}

/** General ledger / account activity for one account in a period. */
export async function accountActivityFromPosted(
  db: Db,
  ctx: Ctx,
  accountId: string,
  from: string,
  to: string,
) {
  
    const ops = await import('./ops-twigga');
    return ops.accountActivityFromPostedTwigga(ctx, accountId, from, to);
}

/** Statement of Financial Position from posted asset/liability/equity balances. */
export async function statementOfFinancialPosition(
  db: Db,
  ctx: Ctx,
  asOf: string,
) {
  
    const ops = await import('./ops-twigga');
    return ops.statementOfFinancialPositionTwigga(ctx, asOf);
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
  
    const ops = await import('./ops-twigga');
    return ops.cashFlowFromPostedTwigga(ctx, from, to);
}

/** Budget planned vs posted actuals by budget line account. */
export async function budgetVsActualFromPosted(
  db: Db,
  ctx: Ctx,
  organisationalUnitId?: string,
) {
  
    const ops = await import('./ops-twigga');
    return ops.budgetVsActualFromPostedTwigga(ctx, organisationalUnitId);
}

/** Project financial summary from posted contributions vs posted expenses. */
export async function projectFinancialReport(db: Db, ctx: Ctx, projectId?: string) {
  
    const ops = await import('./ops-twigga');
    return ops.projectFinancialReportTwigga(ctx, projectId);
}
