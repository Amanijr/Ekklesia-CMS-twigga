import { can } from '@/modules/access-control/can';
import type { Ctx } from '@/platform/auth';
import { forbidden } from '@/platform/errors';

export function assertCanRequestDisbursement(ctx: Ctx): void {
  if (!can(ctx, 'disbursements:request')) throw forbidden();
}

export function assertCanApproveDisbursement(ctx: Ctx): void {
  if (!can(ctx, 'disbursements:approve')) throw forbidden();
}

export function assertCanPayDisbursement(ctx: Ctx): void {
  if (!can(ctx, 'disbursements:pay')) throw forbidden();
}

export function assertCanReadExpenses(ctx: Ctx): void {
  if (
    !can(ctx, 'disbursements:request') &&
    !can(ctx, 'disbursements:approve') &&
    !can(ctx, 'disbursements:pay') &&
    !can(ctx, 'finance_reports:read')
  ) {
    throw forbidden();
  }
}

export function assertCanReadApprovals(ctx: Ctx): void {
  if (
    !can(ctx, 'disbursements:approve') &&
    !can(ctx, 'disbursements:request') &&
    !can(ctx, 'budgets:approve') &&
    !can(ctx, 'budgets:write') &&
    !can(ctx, 'announcements:publish') &&
    !can(ctx, 'memberships:approve')
  ) {
    throw forbidden();
  }
}

export function assertCanReadLeadershipReports(ctx: Ctx): void {
  if (
    !can(ctx, 'memberships:read') &&
    !can(ctx, 'finance_reports:read') &&
    !can(ctx, 'units:read') &&
    !can(ctx, 'budgets:read') &&
    !can(ctx, 'projects:read') &&
    !can(ctx, 'disbursements:approve')
  ) {
    throw forbidden();
  }
}

/** Finance-audience reports (+ the senior-pastor money-flow summary). */
function isFinanceReportId(reportId: string): boolean {
  return reportId.startsWith('R-FIN-') || reportId === 'R-SP-05';
}

/**
 * Per-report access. Finance holders (`finance_reports:read`) may run finance
 * reports only — pastoral, membership, attendance and communications reports
 * need their own operational permission. Unknown ids return true so the
 * service can answer with its "not implemented" validation error.
 */
export function canRunReport(ctx: Ctx, reportId: string): boolean {
  if (isFinanceReportId(reportId)) {
    return (
      can(ctx, 'finance_reports:read') ||
      can(ctx, 'journals:read') ||
      can(ctx, 'budgets:read') ||
      can(ctx, 'projects:read') ||
      can(ctx, 'disbursements:approve')
    );
  }

  switch (reportId) {
    case 'R-SP-02':
      return (
        can(ctx, 'memberships:read') ||
        can(ctx, 'attendance:stats_leadership') ||
        can(ctx, 'attendance:record')
      );
    case 'R-SP-01':
    case 'R-SP-03':
    case 'R-SP-04':
    case 'R-SP-06':
    case 'R-ADM-01':
    case 'R-ADM-03':
      return (
        can(ctx, 'memberships:read') ||
        can(ctx, 'attendance:stats_leadership') ||
        can(ctx, 'units:write') ||
        can(ctx, 'church:update')
      );
    case 'R-UNIT-01':
    case 'R-UNIT-03':
    case 'R-UNIT-04':
      return (
        can(ctx, 'units:read') ||
        can(ctx, 'participations:read') ||
        can(ctx, 'attendance:read') ||
        can(ctx, 'attendance:stats_leadership')
      );
    case 'R-UNIT-02':
      return (
        can(ctx, 'participations:read') ||
        can(ctx, 'units:write') ||
        can(ctx, 'memberships:read')
      );
    default:
      return true;
  }
}

export function assertCanRunReport(ctx: Ctx, reportId: string): void {
  if (!canRunReport(ctx, reportId)) throw forbidden();
}

export function assertCanManageDelegations(ctx: Ctx): void {
  // SP / admin path: appointments:write or roles:assign or church:update
  if (
    !can(ctx, 'appointments:write') &&
    !can(ctx, 'roles:assign') &&
    !can(ctx, 'church:update')
  ) {
    throw forbidden();
  }
}

export function assertCanWriteBudgets(ctx: Ctx): void {
  if (!can(ctx, 'budgets:write') && !can(ctx, 'finance_reports:read')) {
    throw forbidden();
  }
}

export function assertCanApproveBudgets(ctx: Ctx): void {
  if (!can(ctx, 'budgets:approve')) throw forbidden();
}

export function assertCanReadBudgets(ctx: Ctx): void {
  if (
    !can(ctx, 'budgets:read') &&
    !can(ctx, 'budgets:write') &&
    !can(ctx, 'budgets:approve') &&
    !can(ctx, 'finance_reports:read')
  ) {
    throw forbidden();
  }
}

export function assertCanRequestAppointment(ctx: Ctx): void {
  if (
    !can(ctx, 'appointments:write') &&
    !can(ctx, 'units:write') &&
    !can(ctx, 'church:update')
  ) {
    throw forbidden();
  }
}

export function assertCanDecideAppointment(ctx: Ctx): void {
  if (!can(ctx, 'appointments:write')) throw forbidden();
}

export function assertCanWriteMinutes(ctx: Ctx): void {
  if (
    !can(ctx, 'units:write') &&
    !can(ctx, 'church:update') &&
    !can(ctx, 'announcements:write')
  ) {
    throw forbidden();
  }
}

export function assertCanReadMinutes(ctx: Ctx): void {
  if (
    !can(ctx, 'units:read') &&
    !can(ctx, 'units:write') &&
    !can(ctx, 'church:update') &&
    !can(ctx, 'announcements:write')
  ) {
    throw forbidden();
  }
}

/** Grants a delegator is trying to hand over without holding them. */
export function grantsNotHeld(ctx: Ctx, grants: readonly string[]): string[] {
  return grants.filter((g) => !ctx.permissions.has(g));
}
