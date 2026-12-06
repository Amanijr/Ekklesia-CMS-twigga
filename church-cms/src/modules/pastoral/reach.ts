import { and, countDistinct, eq, inArray, isNull } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { notFound } from '@/platform/errors';
import { memberships } from '@/modules/membership/db-schema';
import { participations } from '@/modules/ministries/db-schema';
import { assertCanWritePastoralContent } from './policies';
import * as repo from './repository';

/** Aggregate-only estimated reach for a draft/published pastoral post. */
export async function estimatePastoralReach(
  ctx: Ctx,
  contentId: string,
): Promise<{ estimatedMembers: number }> {
  assertCanWritePastoralContent(ctx);
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, contentId);
  if (!row) throw notFound();

  const audiences = await repo.listPastoralContentAudiences(db, ctx, contentId);
  const allMembers =
    audiences.length === 0 ||
    audiences.some((a) => a.audienceType === 'all_members');

  if (allMembers) {
    const [agg] = await db
      .select({ total: countDistinct(memberships.personId) })
      .from(memberships)
      .where(
        and(
          eq(memberships.churchId, ctx.churchId),
          eq(memberships.status, 'active'),
          isNull(memberships.deletedAt),
        ),
      );
    return { estimatedMembers: Number(agg?.total ?? 0) };
  }

  const unitIds = audiences
    .filter((a) => a.audienceType === 'organisational_unit')
    .map((a) => a.organisationalUnitId)
    .filter((id): id is string => Boolean(id));

  if (unitIds.length === 0) {
    return { estimatedMembers: 0 };
  }

  const [agg] = await db
    .select({ total: countDistinct(participations.personId) })
    .from(participations)
    .where(
      and(
        eq(participations.churchId, ctx.churchId),
        eq(participations.status, 'active'),
        inArray(participations.organisationalUnitId, unitIds),
        isNull(participations.deletedAt),
      ),
    );

  return { estimatedMembers: Number(agg?.total ?? 0) };
}
