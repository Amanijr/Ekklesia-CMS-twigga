import { can } from '@/modules/access-control/can';
import type { Ctx } from '@/platform/auth';
import { forbidden } from '@/platform/errors';

export function assertCanConfidentialRead(ctx: Ctx): void {
  if (!can(ctx, 'partnerships:confidential_read')) throw forbidden();
}

export function assertCanWritePartnerships(ctx: Ctx): void {
  if (
    !can(ctx, 'partnerships:write') &&
    !can(ctx, 'partnerships:confidential_read')
  ) {
    throw forbidden();
  }
}

export function assertCanApprovePartnerships(ctx: Ctx): void {
  if (!can(ctx, 'partnerships:approve')) throw forbidden();
}

export function assertCanRecordPartnershipPayment(ctx: Ctx): void {
  if (!can(ctx, 'partnerships:payment_record')) throw forbidden();
}

export function assertCanVerifyPartnershipPayment(ctx: Ctx): void {
  if (!can(ctx, 'partnerships:payment_verify')) throw forbidden();
}

export function assertCanReadAggregates(ctx: Ctx): void {
  if (
    !can(ctx, 'partnerships:aggregate_read') &&
    !can(ctx, 'partnerships:confidential_read')
  ) {
    throw forbidden();
  }
}

export function canConfidentialRead(ctx: Ctx): boolean {
  return can(ctx, 'partnerships:confidential_read');
}
