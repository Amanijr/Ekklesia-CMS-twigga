import { can } from '@/modules/access-control/can';
import type { Ctx } from '@/platform/auth';
import { forbidden } from '@/platform/errors';

export function assertCanReadFunds(ctx: Ctx): void {
  if (!can(ctx, 'funds:read')) throw forbidden();
}
export function assertCanWriteFunds(ctx: Ctx): void {
  if (!can(ctx, 'funds:write')) throw forbidden();
}
export function assertCanReadAccounts(ctx: Ctx): void {
  if (!can(ctx, 'accounts:read')) throw forbidden();
}
export function assertCanWriteAccounts(ctx: Ctx): void {
  if (!can(ctx, 'accounts:write')) throw forbidden();
}
export function assertCanWritePeriods(ctx: Ctx): void {
  if (!can(ctx, 'periods:write')) throw forbidden();
}
export function assertCanReadOfferings(ctx: Ctx): void {
  if (
    !can(ctx, 'offerings:read') &&
    !can(ctx, 'offerings:write') &&
    !can(ctx, 'offerings:verify')
  ) {
    throw forbidden();
  }
}
export function assertCanWriteOfferings(ctx: Ctx): void {
  if (!can(ctx, 'offerings:write')) throw forbidden();
}
export function assertCanVerifyOfferings(ctx: Ctx): void {
  if (!can(ctx, 'offerings:verify')) throw forbidden();
}
export function assertCanReadPledges(ctx: Ctx): void {
  if (!can(ctx, 'pledges:read')) throw forbidden();
}
export function assertCanWritePledges(ctx: Ctx): void {
  if (!can(ctx, 'pledges:write')) throw forbidden();
}
export function assertCanFollowUpPledges(ctx: Ctx): void {
  if (!can(ctx, 'pledges:follow_up')) throw forbidden();
}
export function assertCanReadJournals(ctx: Ctx): void {
  if (!can(ctx, 'journals:read')) throw forbidden();
}
export function assertCanDraftJournals(ctx: Ctx): void {
  if (!can(ctx, 'journals:draft')) throw forbidden();
}
export function assertCanPostJournals(ctx: Ctx): void {
  if (!can(ctx, 'journals:post')) throw forbidden();
}
export function assertCanReverseJournals(ctx: Ctx): void {
  if (!can(ctx, 'journals:reverse')) throw forbidden();
}
export function assertCanReadTransfers(ctx: Ctx): void {
  if (
    !can(ctx, 'transfers:write') &&
    !can(ctx, 'accounts:read') &&
    !can(ctx, 'funds:read') &&
    !can(ctx, 'finance_reports:read')
  ) {
    throw forbidden();
  }
}
export function assertCanWriteTransfers(ctx: Ctx): void {
  if (!can(ctx, 'transfers:write')) throw forbidden();
}
export function assertCanReadReconciliations(ctx: Ctx): void {
  if (
    !can(ctx, 'reconciliations:write') &&
    !can(ctx, 'accounts:read') &&
    !can(ctx, 'transfers:write') &&
    !can(ctx, 'finance_reports:read')
  ) {
    throw forbidden();
  }
}
export function assertCanWriteReconciliations(ctx: Ctx): void {
  if (!can(ctx, 'reconciliations:write')) throw forbidden();
}
export function assertCanReadProjects(ctx: Ctx): void {
  if (!can(ctx, 'projects:read') && !can(ctx, 'projects:write')) throw forbidden();
}
export function assertCanWriteProjects(ctx: Ctx): void {
  if (!can(ctx, 'projects:write')) throw forbidden();
}
export function assertCanAssignProjects(ctx: Ctx): void {
  if (!can(ctx, 'projects:assign') && !can(ctx, 'projects:write')) throw forbidden();
}
export function assertCanExpressProjectInterest(ctx: Ctx): void {
  if (!can(ctx, 'projects:interest') && !can(ctx, 'projects:read')) throw forbidden();
}
/** Finance write, or member with projects:read/interest (self-record path). */
export function assertCanRecordProjectPayment(ctx: Ctx): void {
  if (
    can(ctx, 'projects:write') ||
    can(ctx, 'projects:read') ||
    can(ctx, 'projects:interest')
  ) {
    return;
  }
  throw forbidden();
}
