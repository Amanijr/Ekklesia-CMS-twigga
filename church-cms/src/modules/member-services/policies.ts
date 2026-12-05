import type { Ctx } from '@/platform/auth';
import { can } from '@/modules/access-control/can';
import { forbidden } from '@/platform/errors';
import type { ServiceType } from './constants';
import { isAppointmentLike, isEnquiry, isLetter } from './constants';

/** Member may create/cancel/pick own requests when they have a person link. */
export function assertMemberPerson(ctx: Ctx): string {
  if (!ctx.actor.personId) {
    throw forbidden('Link a person profile to use member services.');
  }
  return ctx.actor.personId;
}

export function assertCanReadStaffInbox(ctx: Ctx): void {
  if (
    can(ctx, 'memberships:approve') ||
    can(ctx, 'announcements:publish') ||
    can(ctx, 'church:update') ||
    can(ctx, 'disbursements:approve') ||
    can(ctx, 'disbursements:request') ||
    can(ctx, 'participations:approve') ||
    can(ctx, 'units:write')
  ) {
    return;
  }
  throw forbidden();
}

export function assertCanDecideType(ctx: Ctx, serviceType: ServiceType): void {
  if (serviceType === 'financial_aid') {
    if (
      can(ctx, 'memberships:approve') ||
      can(ctx, 'announcements:publish') ||
      can(ctx, 'units:write') ||
      can(ctx, 'participations:approve')
    ) {
      return;
    }
    throw forbidden();
  }
  if (serviceType === 'volunteer_interest') {
    if (can(ctx, 'participations:approve') || can(ctx, 'units:write')) return;
    throw forbidden();
  }
  if (isLetter(serviceType)) {
    if (can(ctx, 'church:update') || can(ctx, 'memberships:approve')) return;
    throw forbidden();
  }
  if (
    isAppointmentLike(serviceType) ||
    isEnquiry(serviceType) ||
    serviceType === 'testimony'
  ) {
    if (
      can(ctx, 'memberships:approve') ||
      can(ctx, 'announcements:publish') ||
      can(ctx, 'church:update')
    ) {
      return;
    }
    throw forbidden();
  }
  throw forbidden();
}

export function assertCanActOnFinanceAid(ctx: Ctx): void {
  if (can(ctx, 'disbursements:request') || can(ctx, 'disbursements:approve')) {
    return;
  }
  throw forbidden();
}

export function assertNotSelfDecide(
  ctx: Ctx,
  requesterUserId: string | null | undefined,
): void {
  if (requesterUserId && requesterUserId === ctx.actor.userAccountId) {
    throw forbidden('You cannot decide on a request you submitted.');
  }
}
