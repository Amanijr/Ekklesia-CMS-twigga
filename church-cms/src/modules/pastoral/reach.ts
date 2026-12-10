import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { notFound } from '@/platform/errors';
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
  const { estimatePastoralReachTwigga } = await import('./studio-twigga');
  return { estimatedMembers: await estimatePastoralReachTwigga(ctx, audiences) };
}
