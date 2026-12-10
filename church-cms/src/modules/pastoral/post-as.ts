import { can } from '@/modules/access-control/can';
import type { Ctx } from '@/platform/auth';
import { forbidden, validationFailed } from '@/platform/errors';

/**
 * Church-wide publishers may post as any unit (or church/null).
 * Ministry leaders may only post as units they actively lead.
 * Posting as church (null) requires pastoral_content:publish or write.
 */
export function canPostAsChurchWide(ctx: Ctx): boolean {
  return (
    can(ctx, 'pastoral_content:publish') || can(ctx, 'pastoral_content:approve')
  );
}

export async function assertCanPostAs(
  ctx: Ctx,
  unitId: string | null | undefined,
): Promise<void> {
  const churchWide =
    can(ctx, 'pastoral_content:publish') || can(ctx, 'pastoral_content:approve');

  if (unitId == null || unitId === '') {
    if (
      !churchWide &&
      !can(ctx, 'pastoral_content:write')
    ) {
      throw forbidden();
    }
    return;
  }

  if (churchWide) {
    const { unitExistsTwigga } = await import('./studio-twigga');
    if (!(await unitExistsTwigga(ctx, unitId))) {
      throw validationFailed([
        {
          field: 'authoringUnitId',
          code: 'invalid',
          message: 'Authoring unit not found',
        },
      ]);
    }
    return;
  }

  const personId = ctx.actor.personId;
  if (!personId) throw forbidden();

  const { personLeadsUnitTwigga } = await import('./studio-twigga');
  if (!(await personLeadsUnitTwigga(ctx, personId, unitId))) {
    throw forbidden();
  }
}
