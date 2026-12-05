import type { Ctx } from '@/platform/auth';
import { can } from '@/modules/access-control/can';
import { forbidden } from '@/platform/errors';

/** Private notes are self-only; require a linked person on the session. */
export function assertMemberPerson(ctx: Ctx): string {
  if (!ctx.actor.personId) {
    throw forbidden('Link a person profile to manage private offering notes.');
  }
  return ctx.actor.personId;
}

/** Finance officers who may work the member giving query queue. */
export function canResolveFinancialQueries(ctx: Ctx): boolean {
  return (
    can(ctx, 'offerings:write') ||
    can(ctx, 'offerings:verify') ||
    can(ctx, 'finance_reports:read') ||
    can(ctx, 'partnerships:confidential_read')
  );
}

export function assertCanResolveFinancialQueries(ctx: Ctx): void {
  if (!canResolveFinancialQueries(ctx)) {
    throw forbidden('You cannot resolve member financial queries.');
  }
}
