import { can } from '@/modules/access-control/can';
import type { Ctx } from '@/platform/auth';
import { forbidden } from '@/platform/errors';

export function assertCanModerateMemberPosts(ctx: Ctx): void {
  if (!can(ctx, 'member_posts:moderate')) throw forbidden();
}

export function requirePersonId(ctx: Ctx): string {
  if (!ctx.actor.personId) throw forbidden();
  return ctx.actor.personId;
}
