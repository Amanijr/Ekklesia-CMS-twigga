import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import {
  refuseUnmigratedExport,
  exportPeopleRowsTwigga,
  exportAttendanceRowsTwigga,
  countPeopleExportPreviewTwigga,
  countAttendanceExportPreviewTwigga,
} from './repository-twigga';
import { EXPORT_ROW_CAP } from './constants';
import type { ExportKind } from './constants';

export async function exportPeopleRows(db: Db, ctx: Ctx) {
  return exportPeopleRowsTwigga(ctx);
}

export async function exportAttendanceRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  return exportAttendanceRowsTwigga(ctx, from, to);
}

export async function exportFinanceOfferingRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  const ops = await import('@/modules/finance/ops-twigga');
  return ops.exportFinanceOfferingRowsTwigga(ctx, from, to);
}

export async function exportFinanceExpenseRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  const ops = await import('@/modules/finance/ops-twigga');
  return ops.exportFinanceExpenseRowsTwigga(ctx, from, to);
}

export async function exportFinanceJournalRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  const ops = await import('@/modules/finance/ops-twigga');
  return ops.exportFinanceJournalRowsTwigga(ctx, from, to);
}

export async function exportFinancePledgeRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  const ops = await import('@/modules/finance/ops-twigga');
  return ops.exportFinancePledgeRowsTwigga(ctx, from, to);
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
  const ops = await import('@/modules/finance/ops-twigga');
  return ops.exportFinancePartnershipContributionRowsTwigga(ctx, from, to);
}

/** Member giving correction cases created in range (no private Sunday notes). */
export async function exportFinanceGivingQueryRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  const { listGivingQueryExportRowsTwigga } = await import(
    '@/modules/giving/repository-twigga'
  );
  return listGivingQueryExportRowsTwigga(ctx, from, to, EXPORT_ROW_CAP);
}

/** Posted trial balance lines for the period (same shape as R-FIN-01). */
export async function exportFinanceTrialBalanceRows(
  db: Db,
  ctx: Ctx,
  from: string,
  to: string,
) {
  const ops = await import('@/modules/finance/ops-twigga');
  return ops.exportFinanceTrialBalanceRowsTwigga(ctx, from, to);
}

export async function countExportPreview(
  db: Db,
  ctx: Ctx,
  kind: ExportKind,
  from?: string,
  to?: string,
) {
  if (kind === 'people') return countPeopleExportPreviewTwigga(ctx);
  if (kind === 'attendance') {
    return countAttendanceExportPreviewTwigga(ctx, from, to);
  }
  if (kind === 'finance_giving_queries') {
    const { countGivingQueryExportTwigga } = await import(
      '@/modules/giving/repository-twigga'
    );
    return countGivingQueryExportTwigga(ctx, from, to);
  }
  if (
    kind === 'finance' ||
    kind === 'finance_expenses' ||
    kind === 'finance_journals' ||
    kind === 'finance_pledges' ||
    kind === 'finance_trial_balance' ||
    kind === 'finance_partnership_contributions'
  ) {
    const ops = await import('@/modules/finance/ops-twigga');
    return ops.countFinanceExportPreviewTwigga(ctx, kind, from, to);
  }
  return refuseUnmigratedExport();
}
