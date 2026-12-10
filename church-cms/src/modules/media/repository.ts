import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import * as twigga from './repository-twigga';

export async function insertMediaAsset(
  db: Db,
  ctx: Ctx,
  input: {
    id?: string;
    storageKey: string;
    contentType: string;
    byteSize: number;
    kind: string;
    originalFileName?: string | null;
    contentSha256?: string | null;
    widthPx?: number | null;
    heightPx?: number | null;
    durationSeconds?: number | null;
    processingStatus?: string;
    metadata?: Record<string, unknown>;
  },
) {
  
    return twigga.insertMediaAssetTwigga(ctx, input);
}

export async function getMediaAsset(db: Db, ctx: Ctx, id: string) {
  
    return twigga.getMediaAssetTwigga(ctx, id);
}

export async function findMediaBySha256(
  db: Db,
  ctx: Ctx,
  sha256: string,
  kinds?: string[],
) {
  
    return twigga.findMediaBySha256Twigga(ctx, sha256, kinds);
}

export async function listMediaAssets(
  db: Db,
  ctx: Ctx,
  opts: {
    kinds?: string[];
    q?: string;
    limit?: number;
  },
) {
  
    return twigga.listMediaAssetsTwigga(ctx, opts);
}

export async function updateMediaAsset(
  db: Db,
  ctx: Ctx,
  id: string,
  patch: {
    contentType?: string;
    byteSize?: number;
    widthPx?: number | null;
    heightPx?: number | null;
    durationSeconds?: number | null;
    processingStatus?: string;
    metadata?: Record<string, unknown>;
    contentSha256?: string | null;
  },
) {
  
    return twigga.updateMediaAssetTwigga(ctx, id, patch);
}

/** Soft-delete a media row owned by this church. Returns the storage key if found. */
export async function softDeleteMediaAsset(db: Db, ctx: Ctx, id: string) {
  
    return twigga.softDeleteMediaAssetTwigga(ctx, id);
}
