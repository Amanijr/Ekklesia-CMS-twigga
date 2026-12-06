import { can } from '@/modules/access-control/can';
import type { Ctx } from '@/platform/auth';
import { forbidden } from '@/platform/errors';
import type { ExportKind } from './constants';

function isFinanceExportKind(kind: ExportKind): boolean {
  return (
    kind === 'finance' ||
    kind === 'finance_expenses' ||
    kind === 'finance_journals' ||
    kind === 'finance_pledges' ||
    kind === 'finance_trial_balance' ||
    kind === 'finance_partnership_contributions' ||
    kind === 'finance_giving_queries'
  );
}

export function assertCanRunExport(ctx: Ctx, kind: ExportKind): void {
  if (!can(ctx, 'exports:run')) throw forbidden();

  if (kind === 'people' && !can(ctx, 'people:read')) throw forbidden();
  if (
    kind === 'attendance' &&
    !can(ctx, 'attendance:read') &&
    !can(ctx, 'attendance:stats_leadership')
  ) {
    throw forbidden();
  }
  if (isFinanceExportKind(kind) && !can(ctx, 'finance_reports:read')) {
    throw forbidden();
  }
}
