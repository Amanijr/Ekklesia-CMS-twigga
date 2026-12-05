import { and, eq, isNull } from 'drizzle-orm';
import { can } from '@/modules/access-control/can';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { forbidden, validationFailed } from '@/platform/errors';
import {
  appointments,
  organisationalUnits,
} from '@/modules/organisation/db-schema';

/**
 * Church-wide publishers may post as any unit (or church/null).
 * Ministry leaders may only post as units they actively lead.
 * Posting as church (null) requires pastoral_content:publish or write.
 */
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
    const db = getDb();
    const [unit] = await db
      .select({ id: organisationalUnits.id })
      .from(organisationalUnits)
      .where(
        and(
          eq(organisationalUnits.id, unitId),
          eq(organisationalUnits.churchId, ctx.churchId),
          isNull(organisationalUnits.deletedAt),
        ),
      )
      .limit(1);
    if (!unit) {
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

  const db = getDb();
  const [led] = await db
    .select({ id: appointments.id })
    .from(appointments)
    .where(
      and(
        eq(appointments.churchId, ctx.churchId),
        eq(appointments.personId, personId),
        eq(appointments.organisationalUnitId, unitId),
        eq(appointments.status, 'active'),
        isNull(appointments.deletedAt),
      ),
    )
    .limit(1);

  if (!led) {
    throw forbidden();
  }
}

export function canPostAsChurchWide(ctx: Ctx): boolean {
  return (
    can(ctx, 'pastoral_content:publish') || can(ctx, 'pastoral_content:approve')
  );
}
