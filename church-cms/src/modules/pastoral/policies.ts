import { can } from '@/modules/access-control/can';
import type { Ctx } from '@/platform/auth';
import { forbidden } from '@/platform/errors';

export function assertCanReadPastoralContent(ctx: Ctx): void {
  if (
    !can(ctx, 'pastoral_content:read') &&
    !can(ctx, 'pastoral_content:write') &&
    !can(ctx, 'pastoral_content:publish') &&
    !can(ctx, 'pastoral_content:approve')
  ) {
    throw forbidden();
  }
}

export function assertCanWritePastoralContent(ctx: Ctx): void {
  if (!can(ctx, 'pastoral_content:write') && !can(ctx, 'pastoral_content:upload')) {
    throw forbidden();
  }
}

/** Templates are editorial — write required (upload-only is not enough). */
export function assertCanManagePastoralTemplates(ctx: Ctx): void {
  if (!can(ctx, 'pastoral_content:write')) {
    throw forbidden();
  }
}

export function assertCanPublishPastoralContent(ctx: Ctx): void {
  if (!can(ctx, 'pastoral_content:publish')) throw forbidden();
}

export function assertCanApprovePastoralContent(ctx: Ctx): void {
  if (!can(ctx, 'pastoral_content:approve') && !can(ctx, 'pastoral_content:publish')) {
    throw forbidden();
  }
}

export function assertCanSchedulePastoralContent(ctx: Ctx): void {
  if (
    !can(ctx, 'pastoral_content:schedule') &&
    !can(ctx, 'pastoral_content:publish')
  ) {
    throw forbidden();
  }
}

export function assertCanManagePastoralMedia(ctx: Ctx): void {
  if (
    !can(ctx, 'pastoral_media:manage') &&
    !can(ctx, 'pastoral_content:upload') &&
    !can(ctx, 'pastoral_content:write') &&
    !can(ctx, 'media:upload')
  ) {
    throw forbidden();
  }
}

export function assertCanModeratePastoralContent(ctx: Ctx): void {
  if (
    !can(ctx, 'pastoral_content:moderate') &&
    !can(ctx, 'pastoral_content:publish')
  ) {
    throw forbidden();
  }
}

export function assertCanReadPastoralAnalytics(ctx: Ctx): void {
  if (
    !can(ctx, 'pastoral_analytics:read') &&
    !can(ctx, 'pastoral_content:publish') &&
    !can(ctx, 'pastoral_content:read')
  ) {
    throw forbidden();
  }
}
