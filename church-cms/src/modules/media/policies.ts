import { can } from '@/modules/access-control/can';
import type { Ctx } from '@/platform/auth';
import { forbidden } from '@/platform/errors';

export function assertCanUploadMedia(ctx: Ctx, kind?: string): void {
  if (
    !can(ctx, 'media:upload') &&
    !can(ctx, 'events:write') &&
    !can(ctx, 'people:update') &&
    !can(ctx, 'church:update')
  ) {
    // Members may upload their own profile photo only.
    if (kind === 'person_photo' && can(ctx, 'preferences:self', { personId: ctx.actor.personId })) {
      return;
    }
    // Eligible members may attach images to moderated member posts (Phase E).
    if (kind === 'member_post_image' && can(ctx, 'preferences:self', { personId: ctx.actor.personId })) {
      return;
    }
    // Staff & stewards may attach supporting receipts, count sheets, slips, or PDFs.
    if (
      kind === 'finance_attachment' &&
      (can(ctx, 'disbursements:request') ||
        can(ctx, 'disbursements:approve') ||
        can(ctx, 'disbursements:pay') ||
        can(ctx, 'offerings:write') ||
        can(ctx, 'offerings:verify') ||
        can(ctx, 'budgets:write') ||
        can(ctx, 'budgets:approve') ||
        can(ctx, 'partnerships:payment_record') ||
        can(ctx, 'partnerships:payment_verify') ||
        can(ctx, 'announcements:write') ||
        can(ctx, 'announcements:publish') ||
        can(ctx, 'appointments:write') ||
        can(ctx, 'projects:write'))
    ) {
      return;
    }
    // Project gallery images for member-facing project stories.
    if (kind === 'project_image' && can(ctx, 'projects:write')) {
      return;
    }
    // Pastoral studio media (covers / attachments). Broader AV formats land in Phase 2.
    if (
      (kind === 'pastoral_attachment' ||
        kind === 'pastoral_cover' ||
        kind === 'pastoral_audio' ||
        kind === 'pastoral_video') &&
      (can(ctx, 'pastoral_content:upload') ||
        can(ctx, 'pastoral_content:write') ||
        can(ctx, 'pastoral_media:manage'))
    ) {
      return;
    }
    throw forbidden();
  }
}

export function assertCanReadMedia(ctx: Ctx): void {
  if (
    !can(ctx, 'media:upload') &&
    !can(ctx, 'events:read') &&
    !can(ctx, 'events:write') &&
    !can(ctx, 'people:read') &&
    !can(ctx, 'church:read') &&
    !can(ctx, 'preferences:self', { personId: ctx.actor.personId }) &&
    !can(ctx, 'disbursements:request') &&
    !can(ctx, 'disbursements:approve') &&
    !can(ctx, 'disbursements:pay') &&
    !can(ctx, 'offerings:read') &&
    !can(ctx, 'offerings:write') &&
    !can(ctx, 'offerings:verify') &&
    !can(ctx, 'budgets:read') &&
    !can(ctx, 'budgets:write') &&
    !can(ctx, 'budgets:approve') &&
    !can(ctx, 'partnerships:confidential_read') &&
    !can(ctx, 'partnerships:payment_verify') &&
    !can(ctx, 'announcements:write') &&
    !can(ctx, 'announcements:publish') &&
    !can(ctx, 'appointments:write') &&
    !can(ctx, 'projects:write') &&
    !can(ctx, 'projects:read') &&
    !can(ctx, 'finance_reports:read') &&
    !can(ctx, 'pastoral_content:read') &&
    !can(ctx, 'pastoral_content:write') &&
    !can(ctx, 'pastoral_media:manage')
  ) {
    throw forbidden();
  }
}
