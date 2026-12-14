import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { conflict } from '@/platform/errors';
import { getMediaAsset } from './repository';

function hasCompleteVariants(metadata: Record<string, unknown> | null): boolean {
  const variants = metadata?.variants;
  if (!variants || typeof variants !== 'object' || Array.isArray(variants)) {
    return false;
  }
  const v = variants as Record<string, unknown>;
  return (
    typeof v.thumb === 'string' &&
    v.thumb.length > 0 &&
    typeof v.card === 'string' &&
    v.card.length > 0 &&
    typeof v.full === 'string' &&
    v.full.length > 0
  );
}

/** Block publish when an image asset has no thumb/card/full WebP set. */
export async function assertImageVariantsReady(
  ctx: Ctx,
  mediaAssetIds: Array<string | null | undefined>,
): Promise<void> {
  const ids = [...new Set(mediaAssetIds.filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return;
  const db = getDb();
  for (const id of ids) {
    const row = await getMediaAsset(db, ctx, id);
    if (!row) continue;
    const ct = (row.contentType ?? '').toLowerCase();
    if (!ct.startsWith('image/')) continue;
    if (!hasCompleteVariants(row.metadata as Record<string, unknown> | null)) {
      throw conflict(
        'Images must finish processing (thumb, card, full) before publishing.',
      );
    }
  }
}
